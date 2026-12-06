// Sandy quant: the statistics behind VRP, PAIR, FACT, SEAS and RBT (panels/quant.html). Pure functions, no network,
// so every one runs under Node and is tested against statsmodels and scipy (tests in the project's sandy-terminal-tests).
//
//   Linear algebra and regression   ols(y, X, { hac }) · solve · inv
//   Distributions                   normCdf · tCdf · tTwo (two-sided t p-value) · bh (Benjamini-Hochberg q-values)
//   Volatility                      rvZero (zero-mean close-to-close) · yangZhang · dailyVar · har (HAR-RV forecast)
//   Unit roots and cointegration    adf (augmented Dickey-Fuller, AIC lag choice) · mackinnonp · coint (Engle-Granger) · halfLife
//   Trading calendar                opexDays · preHolidays · turnOfMonth (all derived from the bars' own dates)
//
// Conventions: prices oldest first; returns are log returns unless named otherwise; vol is annualised with 252 trading days.
(function (root) {
  const ok = n => typeof n === "number" && isFinite(n);
  const sum = a => { let s = 0; for (const x of a) s += x; return s; };
  const mean = a => sum(a) / a.length;
  const variance = a => { const m = mean(a); let s = 0; for (const x of a) s += (x - m) ** 2; return s / (a.length - 1); };
  const sd = a => Math.sqrt(variance(a));
  const quantile = (a, q) => { const s = a.slice().sort((x, y) => x - y), i = (s.length - 1) * q, lo = Math.floor(i); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); };
  const median = a => quantile(a, 0.5);

  // ---------------------------------------------------------------- linear algebra (small dense matrices)
  // Solve A x = b by Gaussian elimination with partial pivoting; b may be a vector or a matrix (array of columns)
  function inv(A) {
    const n = A.length, M = A.map((r, i) => r.slice().concat(Array.from({ length: n }, (_, j) => +(i === j))));
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < 1e-300) throw new Error("singular matrix");
      [M[c], M[p]] = [M[p], M[c]];
      const d = M[c][c]; for (let j = 0; j < 2 * n; j++) M[c][j] /= d;
      for (let r = 0; r < n; r++) if (r !== c && M[r][c]) { const f = M[r][c]; for (let j = 0; j < 2 * n; j++) M[r][j] -= f * M[c][j]; }
    }
    return M.map(r => r.slice(n));
  }
  const matVec = (A, v) => A.map(r => r.reduce((s, x, j) => s + x * v[j], 0));

  // ---------------------------------------------------------------- distributions
  // erf with |error| < 1.2e-7 (Numerical Recipes erfc, Chebyshev fit)
  function erfc(x) {
    const z = Math.abs(x), t = 1 / (1 + 0.5 * z);
    const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 +
      t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
    return x >= 0 ? r : 2 - r;
  }
  const normCdf = x => 0.5 * erfc(-x / Math.SQRT2);
  function lgamma(x) {   // Lanczos, g = 7
    const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x);
    x -= 1; let a = c[0]; const t = x + 7.5; for (let i = 1; i < 9; i++) a += c[i] / (x + i);
    return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
  }
  // Regularised incomplete beta I_x(a, b) (continued fraction, Numerical Recipes betacf)
  function ibeta(x, a, b) {
    if (x <= 0) return 0; if (x >= 1) return 1;
    const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    const cf = (x, a, b) => {
      let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap; if (Math.abs(d) < 1e-300) d = 1e-300; d = 1 / d; let h = d;
      for (let m = 1; m <= 300; m++) {
        const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
        d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; h *= d * c;
        aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
        d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d;
        const del = d * c; h *= del; if (Math.abs(del - 1) < 3e-16) break;
      }
      return h;
    };
    return x < (a + 1) / (a + b + 2) ? bt * cf(x, a, b) / a : 1 - bt * cf(1 - x, b, a) / b;
  }
  const tCdf = (t, df) => { const x = df / (df + t * t), p = 0.5 * ibeta(x, df / 2, 0.5); return t > 0 ? 1 - p : p; };
  const tTwo = (t, df) => ok(t) ? 2 * tCdf(-Math.abs(t), df) : null;           // two-sided p-value
  const nTwo = z => ok(z) ? 2 * normCdf(-Math.abs(z)) : null;
  // Benjamini-Hochberg adjusted p-values (q-values), same order as the input
  function bh(p) {
    const n = p.length, idx = p.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]), q = new Array(n);
    let m = 1;
    for (let r = n - 1; r >= 0; r--) { m = Math.min(m, idx[r][0] * n / (r + 1)); q[idx[r][1]] = m; }
    return q;
  }

  // ---------------------------------------------------------------- OLS
  // y: n values; X: n rows of regressors (include a 1 column yourself for a constant).
  // opts.hac = L → Newey-West (Bartlett kernel, L lags) standard errors with normal p-values, as statsmodels
  // fit(cov_type="HAC", cov_kwds={"maxlags": L}); otherwise classic SEs with t(n − k) p-values.
  function ols(y, X, opts = {}) {
    const n = y.length, k = X[0].length;
    const XtX = Array.from({ length: k }, () => new Array(k).fill(0)), Xty = new Array(k).fill(0);
    for (let i = 0; i < n; i++) { const x = X[i]; for (let a = 0; a < k; a++) { Xty[a] += x[a] * y[i]; for (let b = a; b < k; b++) XtX[a][b] += x[a] * x[b]; } }
    for (let a = 0; a < k; a++) for (let b = 0; b < a; b++) XtX[a][b] = XtX[b][a];
    const XtXi = inv(XtX), b = matVec(XtXi, Xty);
    const resid = y.map((v, i) => v - X[i].reduce((s, x, j) => s + x * b[j], 0));
    const ssr = sum(resid.map(e => e * e)), my = mean(y), sst = sum(y.map(v => (v - my) ** 2));
    const hasConst = X.every(r => r[0] === 1);
    const df = n - k, s2 = ssr / df;
    let cov;
    if (opts.hac != null) {
      const L = opts.hac, S = Array.from({ length: k }, () => new Array(k).fill(0));
      const u = X.map((x, i) => x.map(v => v * resid[i]));
      for (let l = 0; l <= L; l++) {
        const w = l === 0 ? 1 : 1 - l / (L + 1);
        for (let t = l; t < n; t++) for (let a = 0; a < k; a++) for (let c = 0; c < k; c++) {
          const g = u[t][a] * u[t - l][c];
          S[a][c] += w * g; if (l > 0) S[c][a] += w * g;
        }
      }
      cov = XtXi.map((_, i) => XtXi.map((__, j) => {
        let s = 0; for (let a = 0; a < k; a++) for (let c = 0; c < k; c++) s += XtXi[i][a] * S[a][c] * XtXi[c][j]; return s; }));
    } else cov = XtXi.map(r => r.map(v => v * s2));
    const se = cov.map((r, i) => Math.sqrt(r[i])), t = b.map((v, i) => v / se[i]);
    const p = t.map(v => opts.hac != null ? nTwo(v) : tTwo(v, df));
    const r2 = hasConst ? 1 - ssr / sst : 1 - ssr / sum(y.map(v => v * v));
    const llf = -n / 2 * (Math.log(2 * Math.PI) + Math.log(ssr / n) + 1);
    return { b, se, t, p, r2, adjR2: 1 - (1 - r2) * (n - (hasConst ? 1 : 0)) / df, resid, ssr, s2, n, k, df, cov, aic: -2 * llf + 2 * k, llf };
  }

  // ---------------------------------------------------------------- unit roots and cointegration
  // MacKinnon (1994) p-value surfaces, constant case ("c"), N = 1 (ADF on a series) and N = 2 (Engle-Granger, one regressor);
  // and the no-constant case ("n") for N = 1. Coefficients as in statsmodels.tsa.adfvalues (already scaled).
  const MK = {
    c: { max: [2.74, 0.92], min: [-18.83, -18.86], star: [-1.61, -2.62],
         small: [[2.1659, 1.4412, 0.038269], [2.92, 1.5012, 0.039796]],
         large: [[1.7339, 0.93202, -0.12745, -0.010368], [2.1945, 0.64695, -0.29198, -0.042377]] },
    n: { max: [1.51], min: [-19.04], star: [-1.04],
         small: [[0.6344, 1.2378, 0.032496]], large: [[0.4797, 0.93557, -0.06999, 0.033066]] }
  };
  // 2010 critical values (1%, 5%, 10%): [asymptotic, 1/T, 1/T², 1/T³], constant case, N = 1 and N = 2
  const MK2010 = { c: [[[-3.43035, -6.5393, -16.786, -79.433], [-2.86154, -2.8903, -4.234, -40.04], [-2.56677, -1.5384, -2.809, 0]],
                       [[-3.89644, -10.9519, -33.527, 0], [-3.33613, -6.1101, -6.823, 0], [-3.04445, -4.2412, -2.72, 0]]] };
  function mackinnonp(stat, reg = "c", N = 1) {
    const T = MK[reg]; if (!T || !T.max[N - 1]) return null;
    if (stat > T.max[N - 1]) return 1; if (stat < T.min[N - 1]) return 0;
    const c = stat <= T.star[N - 1] ? T.small[N - 1] : T.large[N - 1];
    return normCdf(c.reduce((s, v, i) => s + v * stat ** i, 0));
  }
  const mackinnoncrit = (N, nobs) => MK2010.c[N - 1].map(r => r[0] + r[1] / nobs + r[2] / nobs ** 2 + r[3] / nobs ** 3);
  // Augmented Dickey-Fuller: Δx_t = [c] + γ x_{t−1} + Σ φ_i Δx_{t−i} + e. Lag chosen by AIC over 0..maxlag on a common sample,
  // then re-estimated on the longest sample, exactly as statsmodels adfuller(autolag="AIC").
  function adf(x, opts = {}) {
    const reg = opts.reg || "c", nt = reg === "c" ? 1 : 0, nobs0 = x.length;
    let maxlag = opts.maxlag != null ? opts.maxlag : Math.min(Math.floor(nobs0 / 2) - nt - 1, Math.ceil(12 * Math.pow(nobs0 / 100, 0.25)));
    const dx = x.slice(1).map((v, i) => v - x[i]);
    const design = L => {   // rows for lag L: [x_{t−1}, Δx_{t−1}..Δx_{t−L}] (+ const last), target Δx_t
      const rows = [], y = [];
      for (let t = L; t < dx.length; t++) { const r = [x[t]]; for (let i = 1; i <= L; i++) r.push(dx[t - i]); if (nt) r.push(1); rows.push(r); y.push(dx[t]); }
      return { rows, y };
    };
    let lag = maxlag;
    if (opts.autolag !== false) {
      const full = design(maxlag);
      let best = Infinity;
      for (let L = 0; L <= maxlag; L++) {
        const X = full.rows.map(r => (nt ? [r[r.length - 1]] : []).concat(r.slice(0, L + 1)));
        const f = ols(full.y, X);
        if (f.aic < best - 1e-12) { best = f.aic; lag = L; }
      }
    }
    const d = design(lag), f = ols(d.y, d.rows);
    const stat = f.t[0];
    return { stat, lag, nobs: d.y.length, maxlag, p: mackinnonp(stat, reg, 1), gamma: f.b[0] };
  }
  // Engle-Granger: y = α + β x + e by OLS, ADF (no constant) on e, MacKinnon N = 2 p-value. Same as statsmodels coint(y, x).
  function coint(y, x, opts = {}) {
    const f = ols(y, x.map(v => [1, v]));
    const e = f.resid, a = adf(e, { reg: "n", maxlag: opts.maxlag });
    return { alpha: f.b[0], beta: f.b[1], r2: f.r2, resid: e, stat: a.stat, lag: a.lag, p: mackinnonp(a.stat, "c", 2), crit: mackinnoncrit(2, y.length - 1) };
  }
  // Half-life of mean reversion (trading days) from Δs_t = a + b s_{t−1}: −ln 2 / ln(1 + b); null when b ≥ 0 (no reversion)
  function halfLife(s) {
    const f = ols(s.slice(1).map((v, i) => v - s[i]), s.slice(0, -1).map(v => [1, v]));
    const b = f.b[1];
    return { hl: b < 0 && b > -1 ? -Math.LN2 / Math.log(1 + b) : null, b, t: f.t[1] };
  }

  // ---------------------------------------------------------------- volatility
  // Zero-mean close-to-close realised vol of log returns (the variance-swap convention), annualised
  const rvZero = r => Math.sqrt(252 * sum(r.map(v => v * v)) / r.length);
  // Yang-Zhang (2000) vol from the last n bars (needs n + 1 bars: the first gives the previous close)
  function yangZhang(bars) {
    const n = bars.length - 1; if (n < 2) return null;
    const o = [], c = [], rs = [];
    for (let i = 1; i <= n; i++) {
      const b = bars[i], pc = bars[i - 1].c;
      o.push(Math.log(b.o / pc)); c.push(Math.log(b.c / b.o));
      rs.push(Math.log(b.h / b.c) * Math.log(b.h / b.o) + Math.log(b.l / b.c) * Math.log(b.l / b.o));
    }
    const k = 0.34 / (1.34 + (n + 1) / (n - 1));
    return Math.sqrt(252 * (variance(o) + k * variance(c) + (1 - k) * mean(rs)));
  }
  // One day's variance from its bar and the previous close: overnight² + Rogers-Satchell intraday (drift-free)
  const dailyVar = (b, pc) => Math.log(b.o / pc) ** 2 + Math.log(b.h / b.c) * Math.log(b.h / b.o) + Math.log(b.l / b.c) * Math.log(b.l / b.o);

  // HAR-RV (Corsi 2009) forecast of the mean squared daily log return over the next H trading days.
  //   target_t = mean(r²_{t+1..t+H});  regressors at t: v_t, mean(v_{t−4..t}), mean(v_{t−21..t}), v = dailyVar.
  // Fitted by OLS only on rows whose target is complete by the forecast day (no lookahead). bars: [{d,o,h,l,c}…].
  // Returns the forecast (annualised vol) for the last bar, the fit, and a walk-forward check against the naive forecast
  // (trailing 21-day realised vol) when opts.check is set.
  // exclude: bar indices (earnings reaction days) whose variance is replaced by the mean of the 22 days before them,
  // so the fit describes ordinary days and the earnings jump can be added separately.
  function harFit(bars, end, H, W, exclude) {
    const v = [null], r2 = [null];
    for (let i = 1; i < bars.length; i++) { v.push(dailyVar(bars[i], bars[i - 1].c)); r2.push(Math.log(bars[i].c / bars[i - 1].c) ** 2); }
    if (exclude && exclude.size) for (let i = 1; i < bars.length; i++) if (exclude.has(i)) {
      const a = Math.max(1, i - 22); let sv = 0, sr = 0, m = 0; for (let j = a; j < i; j++) { sv += v[j]; sr += r2[j]; m++; }
      if (m) { v[i] = sv / m; r2[i] = sr / m; }
    }
    const feat = t => { if (t < 22) return null; let w = 0, m = 0; for (let j = t - 4; j <= t; j++) w += v[j]; for (let j = t - 21; j <= t; j++) m += v[j]; return [1, v[t], w / 5, m / 22]; };
    const X = [], y = [];
    for (let t = Math.max(22, end - H - W); t + H <= end; t++) { let s = 0; for (let j = t + 1; j <= t + H; j++) s += r2[j]; X.push(feat(t)); y.push(s / H); }
    return { X, y, feat, r2 };
  }
  function har(bars, opts = {}) {
    const H = opts.H || 21, W = opts.window || 756;
    const last = bars.length - 1;
    const one = end => {
      const { X, y, feat } = harFit(bars, end, H, W, opts.exclude);
      if (y.length < 120) return null;
      const f = ols(y, X), x = feat(end);
      let p = matVec([f.b], x)[0];
      const floor = Math.min(...y); if (!(p > 0)) p = floor;   // a negative fitted variance (rare) falls back to the window's minimum
      return { v: p, vol: Math.sqrt(252 * p), fit: f };
    };
    const cur = one(last);
    if (!cur) return null;
    const out = { vol: cur.vol, b: cur.fit.b, t: cur.fit.t, r2: cur.fit.r2, n: cur.fit.n, H };
    if (opts.check) {   // every 5th day over the last opts.check days whose outcome is known: forecast vs realised, vs naive
      const { r2 } = harFit(bars, last, H, 0, opts.exclude);
      let eH = 0, eN = 0, m = 0;
      for (let t = last - H - opts.check; t <= last - H; t += 5) {
        if (t < 260) continue;
        const f = one(t); if (!f) continue;
        let s = 0; for (let j = t + 1; j <= t + H; j++) s += r2[j];
        const real = Math.sqrt(252 * s / H);
        let q = 0; for (let j = t - 20; j <= t; j++) q += r2[j];
        const naive = Math.sqrt(252 * q / 21);
        eH += (f.vol - real) ** 2; eN += (naive - real) ** 2; m++;
      }
      out.check = m ? { n: m, rmseHar: Math.sqrt(eH / m), rmseNaive: Math.sqrt(eN / m) } : null;
    }
    return out;
  }

  // ---------------------------------------------------------------- trading calendar (from the bars' own dates)
  const iso = d => d.toISOString().slice(0, 10);
  const addD = (d, n) => iso(new Date(Date.parse(d + "T12:00:00Z") + n * 864e5));
  const thirdFri = (y, m) => { const d = new Date(Date.UTC(y, m, 1)); return iso(new Date(Date.UTC(y, m, 1 + (5 - d.getUTCDay() + 7) % 7 + 14))); };
  // Monthly equity option expiry: the third Friday, or the trading day before it when the exchange is closed (e.g. Good Friday)
  function opexDays(dates) {
    const set = new Set(dates), out = [];
    if (!dates.length) return out;
    let y = +dates[0].slice(0, 4), m = +dates[0].slice(5, 7) - 1;
    const endY = +dates[dates.length - 1].slice(0, 4), endM = +dates[dates.length - 1].slice(5, 7) - 1;
    while (y < endY || (y === endY && m <= endM)) {
      let d = thirdFri(y, m), g = 0;
      while (!set.has(d) && g++ < 4) d = addD(d, -1);
      if (set.has(d)) out.push(d);
      if (++m > 11) { m = 0; y++; }
    }
    return out;
  }
  // Trading days followed by a weekday on which the market was closed (a holiday), from the gaps in the dates.
  function preHolidays(dates) {
    const out = [];
    for (let i = 0; i < dates.length - 1; i++) {
      let d = addD(dates[i], 1);
      while (d < dates[i + 1]) { const w = new Date(d + "T12:00:00Z").getUTCDay(); if (w !== 0 && w !== 6) { out.push(dates[i]); break; } d = addD(d, 1); }
    }
    return out;
  }
  // Position of each date in its month: { first: 1-based from the start, last: 1-based from the end }
  function monthPos(dates) {
    const out = new Array(dates.length);
    let s = 0;
    for (let i = 0; i <= dates.length; i++) {
      if (i === dates.length || (i > s && dates[i].slice(0, 7) !== dates[s].slice(0, 7))) {
        for (let j = s; j < i; j++) out[j] = { first: j - s + 1, last: i - j };
        s = i;
      }
    }
    return out;
  }

  // ---------------------------------------------------------------- simple tests
  // Welch two-sample t-test → { t, df, p }
  function welch(a, b) {
    const va = variance(a) / a.length, vb = variance(b) / b.length, t = (mean(a) - mean(b)) / Math.sqrt(va + vb);
    const df = (va + vb) ** 2 / (va * va / (a.length - 1) + vb * vb / (b.length - 1));
    return { t, df, p: tTwo(t, df) };
  }
  // One-sample t-test of mean 0 → { m, t, p, n }
  function tOne(a) { const n = a.length, m = mean(a), t = m / (sd(a) / Math.sqrt(n)); return { m, t, p: tTwo(t, n - 1), n }; }
  // Max drawdown of an equity curve (values, not returns)
  function maxDD(eq) { let pk = -Infinity, dd = 0; for (const v of eq) { pk = Math.max(pk, v); dd = Math.min(dd, v / pk - 1); } return dd; }


  // ================================================================ function cores (panels/quant.html)
  // Index of the first bar on or after a date (bars oldest first); -1 when none
  const idxOnAfter = (dates, d) => { let lo = 0, hi = dates.length; while (lo < hi) { const m = (lo + hi) >> 1; if (dates[m] < d) lo = m + 1; else hi = m; } return lo < dates.length ? lo : -1; };
  const idxOnBefore = (dates, d) => { const i = idxOnAfter(dates, d); return i < 0 ? dates.length - 1 : dates[i] === d ? i : i - 1; };
  // Earnings reaction days: before the open or during the day → that day; after the close → the next trading day.
  // er = [[date, "bmo" | "amc" | "dmh"]…] (SEC 8-K Item 2.02 times from the data job). Returns bar indices.
  function reactionIdx(dates, er) {
    const out = new Set();
    (er || []).forEach(([d, h]) => { let i = idxOnAfter(dates, d); if (i < 0) return; if (h === "amc" && dates[i] === d) i++; if (i < dates.length) out.add(i); });
    return out;
  }

  // ---- VRP: implied vol at each past date against the volatility that followed until that option's expiry.
  // bars: adjusted daily bars; hist: SandyVol.history rows { d, iv, hv, e, k, s, cp }; react: reaction-day indices.
  // Row: { d, iv, hv, e, rv (zero-mean, annualised, over the trading days after d up to e), n, earn (a reaction day inside), spread }
  function vrpHistory(bars, hist, react) {
    const dates = bars.map(b => b.d), last = dates[dates.length - 1], out = [];
    for (const h of hist) {
      const i0 = dates.indexOf(h.d); if (i0 < 0 || !h.e) continue;
      const row = { d: h.d, iv: h.iv, hv: h.hv, e: h.e, k: h.k, s: h.s, cp: h.cp, rv: null };
      if (h.e <= last) {
        const iE = idxOnBefore(dates, h.e);
        if (iE > i0 + 2) {
          const r = []; let earn = false;
          for (let j = i0 + 1; j <= iE; j++) { r.push(Math.log(bars[j].c / bars[j - 1].c)); if (react.has(j)) earn = true; }
          Object.assign(row, { rv: rvZero(r), n: r.length, earn, spread: h.iv - rvZero(r) });
        }
      }
      out.push(row);
    }
    return out;
  }
  // Short ATM straddle, one per monthly expiry: sold at the first date that expiry became the ~30-day one, at the call and put
  // closes, held to expiry and settled at the traded close on expiry day. raw: unadjusted bars (strikes are in traded prices).
  // A split inside the window (raw/adjusted ratio moves more than 20%) voids the trade. P&L in % of the stock price at entry.
  // reactD: the earnings reaction days as dates (raw and adjusted bars can start on different days, so not indices).
  function straddles(hist, raw, adj, reactD, haircut = 0) {
    const rd = raw.map(b => b.d), ad = new Map(adj.map(b => [b.d, b.c])), seen = new Set(), out = [];
    const last = rd[rd.length - 1];
    for (const h of hist) {
      if (!h.e || seen.has(h.e) || !(h.cp > 0) || h.e > last) continue;
      seen.add(h.e);
      const i0 = rd.indexOf(h.d), iE = idxOnBefore(rd, h.e);
      if (i0 < 0 || iE <= i0) continue;
      const r0 = raw[i0].c / ad.get(rd[i0]), r1 = raw[iE].c / ad.get(rd[iE]);
      if (!(r0 > 0 && r1 > 0) || Math.abs(r1 / r0 - 1) > 0.2) continue;
      const prem = h.cp * (1 - haircut), pay = Math.abs(raw[iE].c - h.k);
      let earn = false; for (let j = i0 + 1; j <= iE; j++) if (reactD.has(rd[j])) earn = true;
      out.push({ d: h.d, e: h.e, k: h.k, s: raw[i0].c, prem, pay, pnl: (prem - pay) / raw[i0].c * 100, dte: Math.round((Date.parse(h.e) - Date.parse(h.d)) / 864e5), earn });
    }
    return out;
  }
  // Tercile table of the forward spread (IV − realised that followed) by the signal IV − trailing realised (hv) at entry
  function vrpTerciles(rows) {
    const done = rows.filter(r => ok(r.spread) && ok(r.hv));
    if (done.length < 30) return null;
    const sig = done.map(r => r.iv - r.hv), c1 = quantile(sig, 1 / 3), c2 = quantile(sig, 2 / 3);
    const g = [[], [], []]; done.forEach((r, i) => g[sig[i] <= c1 ? 0 : sig[i] <= c2 ? 1 : 2].push(r));
    return { cuts: [c1, c2], groups: g.map(a => ({ n: a.length, exps: new Set(a.map(r => r.e)).size, mean: mean(a.map(r => r.spread)), hit: a.filter(r => r.spread > 0).length / a.length })) };
  }

  // ---- PAIR: walk-forward pairs trade on log prices. A, B: aligned adjusted closes; dates.
  // Every `every` days, α and β are re-estimated by OLS of log A on log B over the previous L days (data up to that close only);
  // the z-score at each close uses the window's residual mean and SD. A position taken at the close of day t earns day t + 1:
  //   flat → short the spread (−A, +βB) when z > entry, long when z < −entry (only when the window's Engle-Granger p < gate);
  //   exit when z crosses back inside ±exit, when |z| > stop, or after maxHold days. β is fixed at entry until the exit.
//   With lag 1 (default) the decision uses the previous close's z, so a signal seen at one close is traded at the next close.
  // Daily P&L on gross exposure: pos · (rA − β rB) / (1 + |β|); costs: bps of gross at entry and at exit.
  function pairWF(dates, A, B, o = {}) {
    const L = o.L || 252, every = o.every || 21, entry = o.entry || 2, exit = o.exit != null ? o.exit : 0.5, stop = o.stop || 4,
      gate = o.gate != null ? o.gate : 1, cost = (o.bps || 0) / 1e4, maxHold = o.maxHold || Infinity, lag = o.lag != null ? o.lag : 1;
    const la = A.map(Math.log), lb = B.map(Math.log), n = A.length;
    let est = null, pos = 0, bIn = 0, held = 0, eq = 1, cur = null;
    const z = new Array(n).fill(null), ret = new Array(n).fill(0), trades = [], betas = [], equity = [];
    for (let t = L; t < n; t++) {
      // P&L of the position decided at t − 1
      if (pos) { const rA = A[t] / A[t - 1] - 1, rB = B[t] / B[t - 1] - 1; ret[t] = pos * (rA - bIn * rB) / (1 + Math.abs(bIn)); cur.r = (1 + cur.r) * (1 + ret[t]) - 1; held++; }
      if (!est || (t - L) % every === 0) {
        const ya = la.slice(t - L + 1, t + 1), xb = lb.slice(t - L + 1, t + 1);
        let c = null; try { c = gate < 1 ? coint(ya, xb) : null; } catch (e) {}
        const f = c ? { b: [c.alpha, c.beta], resid: c.resid } : ols(ya, xb.map(v => [1, v]));
        est = { a: f.b[0], b: f.b[1], sd: sd(f.resid), m: mean(f.resid), p: c ? c.p : null, d: dates[t] };
        betas.push([dates[t], est.b, est.p]);
      }
      z[t] = (la[t] - est.a - est.b * lb[t] - est.m) / est.sd;
      // act on the previous close's z-score (lag 1, the default: the signal is seen at one close and traded at the next)
      const zs = lag ? z[t - 1] : z[t];
      if (zs == null) { eq *= 1 + ret[t]; equity.push([dates[t], eq]); continue; }
      let close = null;
      if (pos) {
        if (pos === -1 && zs < exit || pos === 1 && zs > -exit) close = "target";
        else if (Math.abs(zs) > stop) close = "stop";
        else if (held >= maxHold) close = "time";
        if (t === n - 1 && !close) { cur.open = true; }
      }
      if (close) { ret[t] -= cost; cur.r = (1 + cur.r) * (1 - cost) - 1; Object.assign(cur, { out: dates[t], why: close, days: held, zOut: zs }); trades.push(cur); pos = 0; cur = null; }
      else if (!pos && t < n - 1 && Math.abs(zs) > entry && Math.abs(zs) < stop && (est.p == null || est.p < gate)) {
        pos = zs > 0 ? -1 : 1; bIn = est.b; held = 0; ret[t] -= cost;
        cur = { in: dates[t], side: pos, beta: bIn, zIn: zs, r: -cost };
      }
      eq *= 1 + ret[t]; equity.push([dates[t], eq]);
    }
    if (cur) trades.push(Object.assign(cur, { open: true, days: held }));
    const live = ret.slice(L), days = live.length, inMkt = live.filter(v => v !== 0).length;
    const m = mean(live), s = sd(live), closed = trades.filter(x => !x.open);
    return { z, est, pos, betas, trades, equity, n: days,
      stats: { ann: Math.pow(eq, 252 / days) - 1, vol: s * Math.sqrt(252), sharpe: s > 0 ? m / s * Math.sqrt(252) : null, mdd: maxDD(equity.map(x => x[1])),
        trades: closed.length, win: closed.length ? closed.filter(x => x.r > 0).length / closed.length : null, avg: closed.length ? mean(closed.map(x => x.r)) : null,
        hold: closed.length ? mean(closed.map(x => x.days)) : null, inMkt: inMkt / days } };
  }

  // ---- FACT: y (returns) on factor returns F[name] (aligned arrays), with a constant, Newey-West lags `hac`.
  // Returns alpha (per period), betas with t and p, R², idiosyncratic SD, variance inflation factors, and each factor's share
  // of the return variance (β_i · cov(f_i, y) / var(y); the shares add up to R²).
  function factorFit(y, F, names, hac = 5) {
    const X = y.map((_, i) => [1].concat(names.map(k => F[k][i])));
    const f = ols(y, X, { hac }), vy = variance(y);
    const vif = names.map((k, j) => { if (names.length < 2) return 1; const others = names.filter(x => x !== k);
      const g = ols(F[k], F[k].map((_, i) => [1].concat(others.map(o => F[o][i])))); return 1 / Math.max(1e-9, 1 - g.r2); });
    const covy = k => { const a = F[k], ma = mean(a), my = mean(y); let s = 0; for (let i = 0; i < y.length; i++) s += (a[i] - ma) * (y[i] - my); return s / (y.length - 1); };
    return { alpha: f.b[0], alphaT: f.t[0], alphaP: f.p[0], r2: f.r2, adjR2: f.adjR2, n: f.n, idio: Math.sqrt(f.ssr / f.df),
      rows: names.map((k, j) => ({ k, b: f.b[j + 1], se: f.se[j + 1], t: f.t[j + 1], p: f.p[j + 1], vif: vif[j], share: f.b[j + 1] * covy(k) / vy })) };
  }

  // ---- SEAS: monthly returns and calendar effects of daily returns. bars: adjusted daily bars (oldest first).
  // Monthly return = last close of the month over the last close of the month before (whole months only).
  // Effects compare the mean daily log return on event days with all other days (Welch t-test); every effect tested is
  // counted in one Benjamini-Hochberg correction, together with the 12 months.
  function seasonality(bars, bench) {
    const dates = bars.map(b => b.d), r = bars.map((b, i) => i ? Math.log(b.c / bars[i - 1].c) : null);
    const bm = bench ? new Map(bench.map((b, i) => [b.d, i ? Math.log(b.c / bench[i - 1].c) : null])) : null;
    const rx = r.map((v, i) => v == null ? null : bm ? (bm.get(dates[i]) == null ? null : v - bm.get(dates[i])) : v);
    // month ends
    const ends = []; for (let i = 0; i < dates.length; i++) if (i === dates.length - 1 || dates[i + 1].slice(0, 7) !== dates[i].slice(0, 7)) ends.push(i);
    const monthly = [];
    for (let j = 1; j < ends.length; j++) {
      const i0 = ends[j - 1], i1 = ends[j];
      if (i1 === dates.length - 1 && !o_monthDone(dates[i1])) continue;   // the current month is not over yet
      let s = 0, full = true; for (let i = i0 + 1; i <= i1; i++) { if (rx[i] == null) { full = false; break; } s += rx[i]; }
      if (full) monthly.push({ ym: dates[i1].slice(0, 7), m: +dates[i1].slice(5, 7), r: Math.exp(s) - 1 });
    }
    const months = Array.from({ length: 12 }, (_, k) => { const a = monthly.filter(x => x.m === k + 1).map(x => x.r);
      return a.length > 2 ? Object.assign(tOne(a), { k: k + 1, med: median(a), hit: a.filter(v => v > 0).length / a.length, vals: a }) : { k: k + 1, n: a.length }; });
    // calendar effects
    const pos = monthPos(dates), opex = new Set(opexDays(dates)), pre = new Set(preHolidays(dates));
    const week = d => Math.floor((Date.parse(d + "T12:00:00Z") / 864e5 + 3) / 7);   // Monday-based week number
    const opexW = new Set([...opex].map(week));
    const dow = d => new Date(d + "T12:00:00Z").getUTCDay();
    const E = [
      ["TURN OF MONTH", "last trading day of the month and the first three of the next", i => pos[i].last === 1 || pos[i].first <= 3],
      ["OPEX DAY", "monthly option expiry day (third Friday, or the day before when the market is closed)", i => opex.has(dates[i])],
      ["OPEX WEEK", "Monday to Friday of the week with the monthly expiry", i => opexW.has(week(dates[i]))],
      ["WEEK AFTER OPEX", "the five trading days after the monthly expiry", i => { for (let k = 1; k <= 5; k++) if (i - k >= 0 && opex.has(dates[i - k])) return true; return false; }],
      ["PRE-HOLIDAY", "trading day before a weekday market holiday", i => pre.has(dates[i])],
      ["MONDAY", "", i => dow(dates[i]) === 1], ["TUESDAY", "", i => dow(dates[i]) === 2], ["WEDNESDAY", "", i => dow(dates[i]) === 3],
      ["THURSDAY", "", i => dow(dates[i]) === 4], ["FRIDAY", "", i => dow(dates[i]) === 5]
    ];
    const effects = E.map(([n, def, f]) => {
      const a = [], b = []; for (let i = 1; i < dates.length; i++) { if (rx[i] == null) continue; (f(i) ? a : b).push(rx[i]); }
      if (a.length < 10) return { n, def, na: a.length };
      const w = welch(a, b);
      return { n, def, na: a.length, nb: b.length, ma: mean(a), mb: mean(b), hit: a.filter(v => v > 0).length / a.length, hitB: b.filter(v => v > 0).length / b.length, t: w.t, p: w.p };
    });
    const ps = months.filter(m => ok(m.p)).map(m => m.p).concat(effects.filter(e => ok(e.p)).map(e => e.p)), q = bh(ps);
    let qi = 0; months.forEach(m => { if (ok(m.p)) m.q = q[qi++]; }); effects.forEach(e => { if (ok(e.p)) e.q = q[qi++]; });
    return { monthly, months, effects, tests: ps.length, first: dates[1], last: dates[dates.length - 1], years: new Set(monthly.map(x => x.ym.slice(0, 4))).size };
  }
  // A month is complete when its last bar is the month's last weekday (holidays aside, close enough: the next month has started)
  function o_monthDone(d) { const x = new Date(d + "T12:00:00Z"); for (let k = 1; k < 7; k++) { const y = new Date(x.getTime() + k * 864e5);
    if (y.getUTCMonth() !== x.getUTCMonth()) return true; const w = y.getUTCDay(); if (w && w < 6) return false; } return true; }


  // ---- RBT: MACRO's regime read rebuilt day by day from data as first published, then a security's returns by regime.
  // The rules are REGIME's own (assets/sandyregime.js): the page passes SandyRegime.SIGNALS when it is loaded; the copy below
  // is the fallback for tests under Node, kept identical by a test.
  const REGIME_RULES = {
    T10Y3M:     { kind: "lvl", rule: v => v < 0 ? -1 : v > 0.5 ? 1 : 0 },
    DFII10:     { kind: "lvl", rule: (v, d) => d > 0.25 ? -1 : d < -0.25 ? 1 : 0 },
    T5YIE:      { kind: "lvl", rule: v => v > 2.75 ? -1 : v < 1.75 ? -1 : 1 },
    DTWEXBGS:   { kind: "pct", rule: (v, d) => d > 2 ? -1 : d < -2 ? 1 : 0 },
    DCOILWTICO: { kind: "pct", rule: (v, d) => d > 15 ? -1 : d < -20 ? -1 : 0 },
    NFCI:       { kind: "lvl", rule: v => v > 0 ? -1 : v < -0.3 ? 1 : 0 },
    NFCICREDIT: { kind: "lvl", rule: v => v > 0 ? -1 : v < -0.3 ? 1 : 0 },
    HYIEF:      { kind: "pct", rule: (v, d) => d > 0.5 ? 1 : d < -1 ? -1 : 0 },
    SPY200:     { kind: "lvl", rule: v => v > 0 ? 1 : -1 }
  };
  // Market quotes that FRED does not revise: when ALFRED's first vintage is much later than the observation (its archive
  // started later), the value is taken as known `lag` business days after its date instead.
  const NOT_REVISED = new Set(["T10Y3M", "DFII10", "T5YIE", "DCOILWTICO"]);
  const bizAdd = (d, n) => { let x = d; while (n > 0) { x = addD(x, 1); const w = new Date(x + "T12:00:00Z").getUTCDay(); if (w && w < 6) n--; } return x; };
  // Value on or before a date in obs[0..j] (sorted by date) → value or null
  const onOrBefore = (obs, j, d) => { let lo = 0, hi = j; if (obs[0][0] > d) return null; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (obs[m][0] <= d) lo = m; else hi = m - 1; } return obs[lo][1]; };
  // rh: regime-hist.json; px: { SPY, HYG, IEF } adjusted bars; dates: trading days to score.
  // Each day uses only FRED values public by that day, and prices up to that day's close.
  // Returns [{ d, score, n, s: { ID: −1|0|1 }, lab: "ON"|"NEUTRAL"|"OFF" }] and per-series counts of assumed publication dates.
  function regimeHistory(rh, px, dates, signals) {
    const RULES = signals ? Object.fromEntries(signals.map(S => [S.id, { kind: S.kind, rule: (v, d) => S.rule(v, d)[0] }])) : REGIME_RULES;
    const series = (rh && rh.series) || {}, prep = {}, assumed = {};
    for (const [id, S] of Object.entries(series)) {
      if (!RULES[id] || !S.obs || !S.obs.length) continue;
      let run = "", a = 0;
      const obs = S.obs.map(([d, v, k]) => {
        let kk = k;
        if (NOT_REVISED.has(id) && (Date.parse(k) - Date.parse(d)) / 864e5 > 10) { kk = bizAdd(d, S.lag || 1); a++; }
        run = kk > run ? kk : run;
        return [d, v, run];
      });
      prep[id] = obs; assumed[id] = a;
    }
    const spy = px.SPY || [], sm = new Map(), cs = [0];
    spy.forEach((b, i) => cs.push(cs[i] + b.c));
    spy.forEach((b, i) => { if (i >= 199) sm.set(b.d, (b.c / ((cs[i + 1] - cs[i - 199]) / 200) - 1) * 100); });
    const ief = new Map((px.IEF || []).map(b => [b.d, b.c])), ratio = (px.HYG || []).filter(b => ief.has(b.d)).map(b => [b.d, b.c / ief.get(b.d) * 100]);
    const ptr = {}; Object.keys(prep).forEach(k => ptr[k] = -1);
    let ri = -1;
    return { assumed, rows: dates.map(d => {
      const s = {};
      for (const [id, obs] of Object.entries(prep)) {
        let j = ptr[id]; while (j + 1 < obs.length && obs[j + 1][2] <= d) j++; ptr[id] = j;
        if (j < 0) continue;
        const v = obs[j][1], b = onOrBefore(obs, j, addD(obs[j][0], -30)), R = RULES[id];
        const ch = ok(b) ? (R.kind === "pct" ? (v / b - 1) * 100 : v - b) : null;
        s[id] = R.rule(v, ch);
      }
      if (sm.has(d)) s.SPY200 = RULES.SPY200.rule(sm.get(d));
      while (ri + 1 < ratio.length && ratio[ri + 1][0] <= d) ri++;
      if (ri >= 0 && ratio[ri][0] === d) { const b = onOrBefore(ratio, ri, addD(d, -30)); if (ok(b)) s.HYIEF = RULES.HYIEF.rule(ratio[ri][1], (ratio[ri][1] / b - 1) * 100); }
      const vals = Object.values(s), score = vals.reduce((x, y) => x + y, 0);
      return { d, score, n: vals.length, s, lab: score >= 2 ? "ON" : score <= -2 ? "OFF" : "NEUTRAL" };
    }) };
  }
  // bars: the security's adjusted bars; reg: regimeHistory rows (any dates). The read at the close of day i is traded at the
  // close of day i + 1 and earns day i + 2. Strategies: always long, long only in RISK-ON, long unless RISK-OFF (cash earns 0;
  // bps per switch). Returns per-regime daily stats and strategy results.
  function regimeBacktest(bars, reg, o = {}) {
    const lag = o.lag != null ? o.lag : 1, cost = (o.bps || 0) / 1e4, minN = o.minN || 6;
    const lab = new Map(reg.filter(r => r.n >= minN).map(r => [r.d, r.lab]));
    const rows = [];
    for (let i = 0; i + 1 + lag < bars.length; i++) {
      const l = lab.get(bars[i].d); if (!l) continue;
      const j = i + 1 + lag; rows.push({ d: bars[j].d, from: bars[i].d, lab: l, r: bars[j].c / bars[j - 1].c - 1 });
    }
    if (rows.length < 60) return null;
    const by = {}; ["ON", "NEUTRAL", "OFF"].forEach(k => {
      const a = rows.filter(x => x.lab === k).map(x => x.r), b = rows.filter(x => x.lab !== k).map(x => x.r);
      by[k] = a.length > 10 ? Object.assign({ n: a.length, share: a.length / rows.length, ann: mean(a) * 252, vol: sd(a) * Math.sqrt(252), sharpe: mean(a) / sd(a) * Math.sqrt(252),
        hit: a.filter(v => v > 0).length / a.length }, b.length > 10 ? welch(a, b) : {}) : { n: a.length, share: a.length / rows.length };
    });
    const strat = (name, inF) => {
      let eq = 1, prev = null, sw = 0, inDays = 0; const curve = [], rr = [];
      rows.forEach(x => { const on = inF(x.lab); let r = on ? x.r : 0; if (prev != null && on !== prev) { r -= cost; sw++; } prev = on; if (on) inDays++; eq *= 1 + r; rr.push(r); curve.push([x.d, eq]); });
      const yrs = rows.length / 252, m = mean(rr), s = sd(rr);
      return { name, cagr: Math.pow(eq, 1 / yrs) - 1, vol: s * Math.sqrt(252), sharpe: s > 0 ? m / s * Math.sqrt(252) : null, mdd: maxDD(curve.map(c => c[1])), inMkt: inDays / rows.length, switches: sw, curve, end: eq };
    };
    return { rows, by, first: rows[0].d, last: rows[rows.length - 1].d,
      strategies: [strat("ALWAYS LONG", () => true), strat("LONG IN RISK-ON ONLY", l => l === "ON"), strat("LONG UNLESS RISK-OFF", l => l !== "OFF")] };
  }

  root.SandyQuant = { ok, sum, mean, variance, sd, quantile, median, inv, ols, normCdf, tCdf, tTwo, nTwo, bh, lgamma, ibeta,
    adf, coint, mackinnonp, mackinnoncrit, halfLife, rvZero, yangZhang, dailyVar, har, thirdFri, opexDays, preHolidays, monthPos,
    welch, tOne, maxDD, addD, idxOnAfter, idxOnBefore, reactionIdx, vrpHistory, straddles, vrpTerciles, pairWF, factorFit, seasonality, REGIME_RULES, regimeHistory, regimeBacktest };
  if (typeof module !== "undefined") module.exports = root.SandyQuant;
})(typeof window !== "undefined" ? window : globalThis);
