// Unit test: journal password protection in assets/sandyjournal.js (AES-256-GCM, key from PBKDF2-SHA256, 600,000 iterations).
// The page code runs in its own sandbox with its own storage stub (no global localStorage), so no other test or page shares it.
const REPO = require('path').join(__dirname, '..', '..').replace(/\\/g, '/');
const fs = require('fs'), vm = require('vm');
let fail = 0; const ck = (n, c, i) => { console.log((c ? "PASS " : "FAIL ") + n, c ? "" : JSON.stringify(i)); if (!c) fail++; };

function page() {   // a fresh "browser page" over the given storage
  const box = { crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa, atob, setTimeout, clearTimeout, Event };
  vm.createContext(box);
  vm.runInContext(fs.readFileSync(REPO + '/assets/sandyjournal.js', 'utf8'), box);
  return box;
}
const disk = new Map();
const stub = { getItem: k => disk.has(k) ? disk.get(k) : null, setItem: (k, v) => { disk.set(k, String(v)); }, removeItem: k => { disk.delete(k); } };
const trade = { id: "abc123", t: "NVDA", side: "L", inst: "S", qty: 10, entry: 100, stop: 95, target: 120, date: "2026-11-02", thesis: "secret thesis" };

(async () => {
  const P1 = page(); P1.localStorage = stub; const J = P1.SandyJournal;
  ck("no password: plain journal", !J.isProtected() && !J.locked());
  ck("plain save", J.save({ v: 1, acct: 50000, trades: [trade] }) && JSON.parse(disk.get(J.KEY)).trades.length === 1);
  let threw = null; try { await J.setPassword("short"); } catch (e) { threw = e.message; }
  ck("password under 10 characters refused", threw && /10 characters/.test(threw), threw);
  await J.setPassword("correct horse battery");
  const stored = disk.get(J.EKEY) || "";
  ck("protected: plain copy removed", J.isProtected() && !disk.has(J.KEY));
  ck("stored text holds no trade data", !/NVDA|secret|50000|abc123/.test(stored), stored.slice(0, 80));
  const env = JSON.parse(stored);
  ck("envelope: PBKDF2-SHA256, 600k, 16-byte salt, 12-byte iv", env.kdf === "PBKDF2-SHA256" && env.iter === 600000 && atob(env.salt).length === 16 && atob(env.iv).length === 12, env);
  ck("unlocked after setting: trades readable", J.load().trades[0].thesis === "secret thesis");

  ck("save while unlocked", J.save({ v: 1, acct: 50000, trades: [trade, { ...trade, id: "def456" }] }));
  await new Promise(r => setTimeout(r, 50));
  const env2 = JSON.parse(disk.get(J.EKEY));
  ck("each save uses a fresh iv, same salt", env2.iv !== env.iv && env2.salt === env.salt);

  J.lock();
  ck("locked: nothing readable", J.locked() && J.load().locked === true && J.load().trades.length === 0);
  ck("locked: save refused", J.save({ v: 1, trades: [] }) === false && disk.get(J.EKEY) === JSON.stringify(env2));

  const P2 = page(); P2.localStorage = stub; const J2 = P2.SandyJournal;   // a new page load
  ck("new page starts locked", J2.locked());
  ck("wrong password refused", (await J2.unlock("wrong horse battery")) === false && J2.locked());
  ck("right password opens it", (await J2.unlock("correct horse battery")) === true && J2.load().trades.length === 2);

  // export / import
  const file = await J2.exportText(J2.load());
  ck("export is encrypted", !/NVDA|secret/.test(file) && JSON.parse(file).kdf === "PBKDF2-SHA256");
  ck("import of own export with the current key", (await J2.importText(file)).trades.length === 2);
  J2.lock();
  const P3 = page(); P3.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }; const J3 = P3.SandyJournal;   // another browser
  let need = null; try { await J3.importText(file); } catch (e) { need = e.needPassword; }
  ck("import elsewhere asks for the password", need === true);
  let wrong = null; try { await J3.importText(file, "nope nope nope"); } catch (e) { wrong = e.message; }
  ck("import with a wrong password fails", /wrong password/.test(wrong || ""), wrong);
  ck("import with the password", (await J3.importText(file, "correct horse battery")).trades[1].id === "def456");
  ck("plain export still imports", (await J3.importText(JSON.stringify({ v: 1, trades: [trade] }))).trades.length === 1);
  let junk = null; try { await J3.importText('{"x":1}'); } catch (e) { junk = e.message; }
  ck("junk file refused", /not a Sandy journal/.test(junk || ""), junk);

  // change and remove the password
  await J2.unlock("correct horse battery");
  await J2.setPassword("a new long passphrase");
  ck("changed password: new salt", JSON.parse(disk.get(J2.EKEY)).salt !== env.salt);
  J2.lock();
  ck("old password no longer opens it", (await J2.unlock("correct horse battery")) === false);
  ck("new password opens it", (await J2.unlock("a new long passphrase")) === true);
  await J2.removePassword();
  ck("password removed: plain journal back", !J2.isProtected() && JSON.parse(disk.get(J2.KEY)).trades.length === 2 && !disk.has(J2.EKEY));

  console.log(fail ? fail + " FAILED" : "ALL PASS");
  process.exit(fail ? 1 : 0);
})();
