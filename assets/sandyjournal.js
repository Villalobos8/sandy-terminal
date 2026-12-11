// Sandy journal: the trade journal's storage and arithmetic (JRNL, BRIEF), kept apart from the page so it can be tested.
//
//   SandyJournal.load() / save(state)   localStorage "mt-journal-v1": { v: 1, acct, trades: [Trade…], exportedAt }; with a password,
//                                       "mt-journal-enc-v1" (encrypted). Pages call await open() first; unlock(pw), lock(), setPassword(pw),
//                                       removePassword(), exportText(s), importText(text, pw) (see "Password protection" below)
//   SandyJournal.risk(tr)               planned risk in $ (stock: qty × |entry − stop|; option: the max loss typed, or premium paid)
//   SandyJournal.pnl(tr, px)            P&L in $ at price px (stock price, or option premium for options)
//   SandyJournal.rOf(tr, px)            R multiple: P&L ÷ planned risk
//   SandyJournal.track(tr, adj, raw)    path since entry from consolidated daily bars → split factor, MFE / MAE, first stop or target touch
//   SandyJournal.stats(trades)          review statistics over closed trades (hit rate with its 95% interval, expectancy, profit factor…)
//   SandyJournal.validate(tr)           list of problems with a trade's plan ([] when sound)
//
// Trade: { id, t, side: "L"|"S", inst: "S"|"O", opt: { exp, k, cp } (options), qty, mult (100), entry, date, stop, target, review,
//   setup, thesis, inval, catalyst, catDate, conv (1-5), maxRisk (options, optional), ctx: { at, regime, score, ivr, iv, px, pxSrc },
//   exit: { date, px, why, plan: true|false, mistakes: [..], lesson } | null, created, edited }
// For options the levels (stop, target) are on the underlying; entry and exit are premiums per share.
(function (root) {
  const KEY = "mt-journal-v1", EKEY = "mt-journal-enc-v1";
  const ok = n => n != null && !isNaN(n) && isFinite(n);
  const blank = () => ({ v: 1, acct: null, trades: [] });
  const sound = s => s && typeof s === "object" && Array.isArray(s.trades);
  const copy = s => JSON.parse(JSON.stringify(s));
  const ls = { get: k => { try { return root.localStorage.getItem(k); } catch (e) { return null; } },
               set: (k, v) => { try { root.localStorage.setItem(k, v); return true; } catch (e) { return false; } },
               del: k => { try { root.localStorage.removeItem(k); } catch (e) {} } };

  // ---------- Password protection (encryption at rest) ----------
  // With a password set, the journal is stored only encrypted, under "mt-journal-enc-v1":
  //   { v: 1, kdf: "PBKDF2-SHA256", iter, salt, iv, ct }   (base64; ct = AES-256-GCM of the journal's JSON, fresh 12-byte iv each save)
  // Key: PBKDF2 with SHA-256, 600,000 iterations, 16-byte random salt (OWASP Password Storage Cheat Sheet; NIST SP 800-132),
  // derived in the browser (WebCrypto) and never stored: it lives in the memory of the open Sandy pages until LOCK or the tab closes.
  // Other Sandy panels in the same browser get it from a page that has it (BroadcastChannel, same origin only).
  // No password, no journal: a forgotten password cannot be recovered.
  const ITER = 600000, MINPW = 10, te = new TextEncoder(), td = new TextDecoder();
  const subtle = () => { const c = root.crypto && root.crypto.subtle; if (!c) throw new Error("encryption needs a secure page (https or localhost)"); return c; };
  const b64 = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(String(s)), c => c.charCodeAt(0));
  const rand = n => root.crypto.getRandomValues(new Uint8Array(n));
  const envelope = text => { try { const e = JSON.parse(text); return e && e.kdf === "PBKDF2-SHA256" && e.salt && e.iv && e.ct && ok(e.iter) ? e : null; } catch (x) { return null; } };
  let key = null, salt = null, mem = null, writing = Promise.resolve(), bc = null;
  const isProtected = () => !!ls.get(EKEY);
  const locked = () => isProtected() && !key;
  async function derive(pw, s, iter) {
    const base = await subtle().importKey("raw", te.encode(pw), "PBKDF2", false, ["deriveKey"]);
    return subtle().deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: s, iterations: iter }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function seal(s, k, sl) {
    const iv = rand(12), ct = new Uint8Array(await subtle().encrypt({ name: "AES-GCM", iv }, k, te.encode(JSON.stringify(s))));
    return JSON.stringify({ v: 1, kdf: "PBKDF2-SHA256", iter: ITER, salt: b64(sl), iv: b64(iv), ct: b64(ct) });
  }
  async function unseal(e, k) {   // throws on a wrong key (the GCM tag does not verify)
    const s = JSON.parse(td.decode(await subtle().decrypt({ name: "AES-GCM", iv: unb64(e.iv) }, k, unb64(e.ct))));
    if (!sound(s)) throw new Error("not a Sandy journal");
    return s;
  }
  const changed = () => { try { root.dispatchEvent && root.dispatchEvent(new Event("sandy-journal")); } catch (e) {} };
  function channel() {
    if (bc || typeof BroadcastChannel === "undefined" || !root.document) return bc;
    bc = new BroadcastChannel("sandy-journal");
    bc.onmessage = async ({ data: m }) => {
      if (!m) return;
      if (m.want && key) bc.postMessage({ key, salt: b64(salt) });
      else if (m.lock) drop();
      else if (m.key && (!key || m.salt !== b64(salt))) await adopt(m.key, unb64(m.salt)).catch(() => {});
    };
    return bc;
  }
  async function adopt(k, sl) {   // a key from another Sandy page: keep it only if it opens what is stored here
    const e = envelope(ls.get(EKEY)); if (!e || e.salt !== b64(sl)) return false;
    mem = await unseal(e, k); key = k; salt = sl; changed(); return true;
  }
  // open(): call once before load() on a page that reads the journal. True when it can be read (no password, or unlocked here or in another Sandy page).
  async function open(wait = 400) {
    if (!isProtected()) return true;
    if (key) return true;
    const c = channel(); if (!c) return false;
    await new Promise(done => { const t = setTimeout(done, wait), h = async ({ data: m }) => { if (m && m.key) { try { if (await adopt(m.key, unb64(m.salt))) { clearTimeout(t); c.removeEventListener("message", h); done(); } } catch (x) {} } };
      c.addEventListener("message", h); c.postMessage({ want: 1 }); });
    return !!key;
  }
  async function unlock(pw) {
    const e = envelope(ls.get(EKEY)); if (!e) return true;
    const sl = unb64(e.salt), k = await derive(String(pw), sl, e.iter);
    try { mem = await unseal(e, k); } catch (x) { return false; }
    key = k; salt = sl; const c = channel(); if (c) c.postMessage({ key, salt: e.salt }); changed(); return true;
  }
  const drop = () => { key = salt = mem = null; changed(); };   // this page only
  function lock() { drop(); const c = channel(); if (c) c.postMessage({ lock: 1 }); }   // every Sandy page
  // setPassword(pw): turn protection on, or change the password (the journal must be readable: no password yet, or unlocked).
  async function setPassword(pw) {
    if (String(pw).length < MINPW) throw new Error("the password needs at least " + MINPW + " characters");
    if (locked()) throw new Error("unlock the journal first");
    const s = load(), sl = rand(16), k = await derive(String(pw), sl, ITER);
    await writing;
    if (!ls.set(EKEY, await seal(s, k, sl))) throw new Error("browser storage is off");
    ls.del(KEY); key = k; salt = sl; mem = s;
    const c = channel(); if (c) c.postMessage({ key, salt: b64(sl) }); changed();
  }
  // removePassword(): store the journal unencrypted again (must be unlocked).
  async function removePassword() {
    if (!isProtected()) return;
    if (!key) throw new Error("unlock the journal first");
    await writing;
    if (!ls.set(KEY, JSON.stringify(mem))) throw new Error("browser storage is off");
    ls.del(EKEY); lock();
  }
  // Export file: encrypted the same way when a password is set (opens with the same password), plain JSON otherwise.
  async function exportText(s) {
    if (!isProtected()) return JSON.stringify(s, null, 1);
    if (!key) throw new Error("unlock the journal first");
    return seal(s, key, salt);
  }
  // Import file → journal state. An encrypted file needs its password unless it was made with the current one.
  async function importText(text, pw) {
    const e = envelope(text);
    if (!e) { const s = JSON.parse(text); if (!sound(s)) throw new Error("not a Sandy journal export"); return s; }
    if (key && e.salt === b64(salt)) { try { return await unseal(e, key); } catch (x) {} }
    if (pw == null) { const err = new Error("this file is password protected"); err.needPassword = true; throw err; }
    try { return await unseal(e, await derive(String(pw), unb64(e.salt), e.iter)); } catch (x) { throw new Error("wrong password for this file"); }
  }
  if (root.addEventListener) root.addEventListener("storage", ev => {
    if (ev.key === KEY) changed();
    else if (ev.key === EKEY && key) { const e = envelope(ev.newValue); if (e && e.salt === b64(salt)) unseal(e, key).then(s => { mem = s; changed(); }).catch(drop); else drop(); }
  });

  // load(): the journal (a fresh copy each call). Locked → an empty journal marked { locked: true }.
  const load = () => {
    if (isProtected()) return mem ? copy(mem) : Object.assign(blank(), { locked: true });
    try { const s = JSON.parse(ls.get(KEY)); if (sound(s)) return s; } catch (e) {} return blank();
  };
  // save(state): true when stored. Encrypted saves are written in order in the background.
  const save = s => {
    if (!isProtected()) return ls.set(KEY, JSON.stringify(s));
    if (!key) return false;
    mem = copy(s); const k = key, sl = salt, snap = mem;
    writing = writing.then(async () => { if (key === k) ls.set(EKEY, await seal(snap, k, sl)); }).catch(() => {});
    return true;
  };
  const dir = tr => tr.side === "S" ? -1 : 1;
  const mult = tr => tr.inst === "O" ? (+tr.mult || 100) : 1;

  function risk(tr) {
    if (tr.inst === "O") {
      if (ok(+tr.maxRisk) && +tr.maxRisk > 0) return +tr.maxRisk;
      return tr.side === "L" && ok(tr.entry) && ok(tr.qty) ? tr.entry * mult(tr) * Math.abs(tr.qty) : null;   // long premium: most you can lose
    }
    return ok(tr.stop) && ok(tr.entry) && ok(tr.qty) && tr.stop !== tr.entry ? Math.abs(tr.entry - tr.stop) * Math.abs(tr.qty) : null;
  }
  const pnl = (tr, px) => ok(px) && ok(tr.entry) && ok(tr.qty) ? (px - tr.entry) * dir(tr) * Math.abs(tr.qty) * mult(tr) : null;
  const rOf = (tr, px) => { const r = risk(tr), p = pnl(tr, px); return ok(r) && r > 0 && ok(p) ? p / r : null; };
  // Underlying move in R: price distance from the underlying's entry level over the distance to the stop (options use undEntry)
  const uR = (tr, px, f = 1) => {
    const e = (tr.inst === "O" ? tr.undEntry : tr.entry) * f, s = tr.stop * f;
    return ok(e) && ok(s) && e !== s && ok(px) ? (px - e) * dir(tr) / Math.abs(e - s) : null;
  };

  // adj, raw: consolidated (SIP) daily bars from the entry date, split-adjusted and as traded. Levels typed at entry are on the
  // as-traded basis; if a split happened since, the factor (adjusted ÷ raw close on the first common day) rescales them.
  // The entry day itself is left out of MFE / MAE and touches (its high and low may come before the fill), and so is the exit
  // day for a closed trade. A bar that reaches both the stop and the target cannot say which came first: flagged "BOTH".
  function track(tr, adj, raw) {
    const out = { f: 1, mfe: null, mae: null, mfeR: null, maeR: null, touch: null, gap: false, days: 0, last: null };
    if (!adj || !adj.length) return out;
    if (raw && raw.length) { const r0 = raw.find(b => b.d === adj[0].d); if (r0 && r0.c > 0) { const f = adj[0].c / r0.c; if (Math.abs(f - 1) > 0.002) out.f = f; } }
    const f = out.f, d = dir(tr), stop = ok(tr.stop) ? tr.stop * f : null, tgt = ok(tr.target) ? tr.target * f : null;
    const end = tr.exit && tr.exit.date;
    const path = adj.filter(b => b.d > tr.date && (!end || b.d < end));
    out.days = path.length; out.last = adj[adj.length - 1];
    if (!path.length) return out;
    const best = d > 0 ? Math.max(...path.map(b => b.h)) : Math.min(...path.map(b => b.l));
    const worst = d > 0 ? Math.min(...path.map(b => b.l)) : Math.max(...path.map(b => b.h));
    out.mfe = best; out.mae = worst; out.mfeR = uR(tr, best, f); out.maeR = uR(tr, worst, f);
    for (const b of path) {
      const hitS = ok(stop) && (d > 0 ? b.l <= stop : b.h >= stop), hitT = ok(tgt) && (d > 0 ? b.h >= tgt : b.l <= tgt);
      if (hitS || hitT) {
        const gapS = hitS && (d > 0 ? b.o <= stop : b.o >= stop), gapT = hitT && (d > 0 ? b.o >= tgt : b.o <= tgt);
        out.touch = { d: b.d, what: hitS && hitT && !gapS && !gapT ? "BOTH" : (hitS && (gapS || !hitT)) ? "STOP" : "TARGET", open: b.o, gap: gapS || gapT };
        break;
      }
    }
    return out;
  }

  // Wilson score interval for a proportion (95%): honest about small samples, unlike k/n ± 1.96·√(p(1−p)/n)
  function wilson(k, n, z = 1.96) {
    if (!n) return [null, null];
    const p = k / n, den = 1 + z * z / n, c = (p + z * z / (2 * n)) / den, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / den;
    return [Math.max(0, c - h), Math.min(1, c + h)];
  }
  // Two-sided 95% Student t critical value for df degrees of freedom
  const tcrit = df => df <= 0 ? null : df >= 120 ? 1.98 : [12.71, 4.30, 3.18, 2.78, 2.57, 2.45, 2.36, 2.31, 2.26, 2.23, 2.20, 2.18, 2.16, 2.14, 2.13, 2.12, 2.11, 2.10, 2.09, 2.09,
    2.08, 2.07, 2.07, 2.06, 2.06, 2.06, 2.05, 2.05, 2.05, 2.04][df - 1] || (df < 60 ? 2.02 : 2.00);
  const days = (a, b) => Math.round((new Date(b + "T12:00:00Z") - new Date(a + "T12:00:00Z")) / 864e5);

  function summary(L) {
    const R = L.map(x => x.R).filter(ok), n = R.length, W = R.filter(r => r > 0), Ls = R.filter(r => r <= 0);
    const mean = n ? R.reduce((a, b) => a + b, 0) / n : null;
    const sd = n > 1 ? Math.sqrt(R.reduce((a, r) => a + (r - mean) ** 2, 0) / (n - 1)) : null;
    const tc = tcrit(n - 1), half = ok(sd) && tc ? tc * sd / Math.sqrt(n) : null;
    const P = L.map(x => x.P).filter(ok), gw = P.filter(p => p > 0).reduce((a, b) => a + b, 0), gl = -P.filter(p => p < 0).reduce((a, b) => a + b, 0);
    return { n, nAll: L.length, wins: W.length, hit: n ? W.length / n : null, ci: wilson(W.length, n), avgW: W.length ? W.reduce((a, b) => a + b, 0) / W.length : null,
      avgL: Ls.length ? Ls.reduce((a, b) => a + b, 0) / Ls.length : null, exp: mean, expCI: ok(half) ? [mean - half, mean + half] : [null, null], sd,
      pf: gl > 0 ? gw / gl : gw > 0 ? Infinity : null, pnl: P.length ? P.reduce((a, b) => a + b, 0) : null, sumR: n ? R.reduce((a, b) => a + b, 0) : null };
  }
  // Review over closed trades. Each closed trade → { tr, R, P, hold }, then the whole book and breakdowns.
  function stats(trades) {
    const C = trades.filter(t => t.exit && ok(t.exit.px)).map(t => ({ tr: t, R: rOf(t, t.exit.px), P: pnl(t, t.exit.px), hold: days(t.date, t.exit.date) }))
      .sort((a, b) => a.tr.exit.date < b.tr.exit.date ? -1 : a.tr.exit.date > b.tr.exit.date ? 1 : 0);
    const all = summary(C);
    // Cumulative R in exit order and its deepest drawdown
    let cum = 0, peak = 0, dd = 0; const curve = [];
    C.forEach(x => { if (!ok(x.R)) return; cum += x.R; peak = Math.max(peak, cum); dd = Math.min(dd, cum - peak); curve.push([x.tr.exit.date, cum, x.tr.t]); });
    const by = (key, lab) => { const g = {}; C.forEach(x => { const ks = [].concat(key(x.tr)); (ks.length ? ks : ["—"]).forEach(k => (g[k] = g[k] || []).push(x)); });
      return Object.entries(g).map(([k, L]) => Object.assign({ k: lab ? lab(k) : k }, summary(L))).sort((a, b) => b.n - a.n || (b.exp || 0) - (a.exp || 0)); };
    const hold = L => { const h = L.map(x => x.hold).filter(ok); return h.length ? h.reduce((a, b) => a + b, 0) / h.length : null; };
    const withR = C.filter(x => ok(x.R));
    const noRisk = C.filter(x => !ok(x.R)).length;
    const blown = withR.filter(x => x.R < -1.2);   // losses beyond the planned risk (+20% slippage allowance)
    return {
      closed: C, all, curve, maxDD: dd,
      holdW: hold(withR.filter(x => x.R > 0)), holdL: hold(withR.filter(x => x.R <= 0)),
      bySetup: by(t => (t.setup || "").toUpperCase() || "—"),
      byRegime: by(t => t.ctx && t.ctx.regime ? t.ctx.regime : "NOT CAPTURED"),
      byConv: by(t => t.conv ? String(t.conv) : "—", k => k === "—" ? k : "CONVICTION " + k),
      bySide: by(t => (t.side === "S" ? "SHORT" : "LONG") + (t.inst === "O" ? " OPTION" : " STOCK")),
      byPlan: by(t => t.exit.plan === true ? "FOLLOWED PLAN" : t.exit.plan === false ? "BROKE PLAN" : "NOT SAID"),
      byMistake: by(t => (t.exit.mistakes || []).length ? t.exit.mistakes : ["NO MISTAKE TAGGED"]),
      byWhy: by(t => t.exit.why || "—"),
      noRisk, blown: blown.map(x => x.tr)
    };
  }

  // Problems with a trade's plan, in plain words. Stops and targets must sit on the right side of the entry level.
  function validate(tr) {
    const p = [], d = dir(tr), lvl = tr.inst === "O" ? tr.undEntry : tr.entry, today = new Date().toISOString().slice(0, 10);
    if (!/^[A-Z][A-Z0-9.\-]{0,9}$/.test(tr.t || "")) p.push("Ticker: type a US ticker, e.g. NVDA");
    if (!ok(tr.entry) || tr.entry <= 0) p.push("Entry price is missing");
    if (!ok(tr.qty) || tr.qty <= 0) p.push("Quantity is missing");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tr.date || "")) p.push("Entry date is missing"); else if (tr.date > today) p.push("Entry date is in the future");
    if (tr.inst === "O") {
      if (!tr.opt || !/^\d{4}-\d{2}-\d{2}$/.test(tr.opt.exp || "") || !(tr.opt.k > 0) || !/^[CP]$/.test(tr.opt.cp || "")) p.push("Option: give expiry, strike and call/put");
      if ((ok(tr.stop) || ok(tr.target)) && !ok(tr.undEntry)) p.push("Option: give the underlying price at entry, so stop and target levels can be tracked");
      if (tr.side === "S" && !(+tr.maxRisk > 0)) p.push("Short option: give the most you accept to lose ($), the R unit");
    }
    if (ok(tr.stop) && ok(lvl) && (tr.stop - lvl) * d >= 0) p.push("Stop is on the wrong side of the entry for a " + (d > 0 ? "long" : "short"));
    if (ok(tr.target) && ok(lvl) && (tr.target - lvl) * d <= 0) p.push("Target is on the wrong side of the entry for a " + (d > 0 ? "long" : "short"));
    if (tr.review && tr.date && tr.review < tr.date) p.push("Review date is before the entry date");
    if (tr.exit) {
      if (!ok(tr.exit.px) || tr.exit.px < 0) p.push("Exit price is missing");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(tr.exit.date || "")) p.push("Exit date is missing");
      else if (tr.date && tr.exit.date < tr.date) p.push("Exit date is before the entry date");
      else if (tr.exit.date > today) p.push("Exit date is in the future");
    }
    return p;
  }

  const api = { KEY, EKEY, MINPW, load, save, open, unlock, lock, locked, isProtected, setPassword, removePassword, exportText, importText, risk, pnl, rOf, uR, track, wilson, tcrit, stats, summary, validate, days };
  root.SandyJournal = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
