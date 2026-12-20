/* 統計関数（外部ライブラリなし） */
(function () {
  const num = (a) => a.map(Number).filter((x) => x !== null && !isNaN(x));
  const mean = (a) => { a = num(a); return a.length ? a.reduce((p, c) => p + c, 0) / a.length : NaN; };
  const sd = (a) => { a = num(a); if (a.length < 2) return NaN; const m = mean(a); return Math.sqrt(a.reduce((p, c) => p + (c - m) ** 2, 0) / (a.length - 1)); };
  const variance = (a) => sd(a) ** 2;

  function lgamma(x) {
    const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x);
    x -= 1; let a = c[0]; const t = x + g + 0.5;
    for (let i = 1; i < g + 2; i++) a += c[i] / (x + i);
    return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
  }
  function betacf(a, b, x) {
    const MAXIT = 300, EPS = 3e-14, FPMIN = 1e-300;
    let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - (qab * x) / qap;
    if (Math.abs(d) < FPMIN) d = FPMIN; d = 1 / d; let hh = d;
    for (let m = 1; m <= MAXIT; m++) {
      const m2 = 2 * m; let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d; hh *= d * c;
      aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d;
      const del = d * c; hh *= del; if (Math.abs(del - 1) < EPS) break;
    }
    return hh;
  }
  // 正則化不完全ベータ関数 I_x(a,b)
  function ibeta(x, a, b) {
    if (x <= 0) return 0; if (x >= 1) return 1;
    const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b;
  }
  // 正則化上側不完全ガンマ Q(a,x)
  function gammaQ(a, x) {
    if (x <= 0) return 1;
    if (x < a + 1) { let sum = 1 / a, del = sum, ap = a; for (let n = 0; n < 500; n++) { ap++; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-15) break; } return 1 - sum * Math.exp(-x + a * Math.log(x) - lgamma(a)); }
    let b = x + 1 - a, c = 1e300, d = 1 / b, hh = d;
    for (let i = 1; i < 500; i++) { const an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300; c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const del = d * c; hh *= del; if (Math.abs(del - 1) < 1e-15) break; }
    return Math.exp(-x + a * Math.log(x) - lgamma(a)) * hh;
  }
  const pT2 = (t, df) => ibeta(df / (df + t * t), df / 2, 0.5);           // 両側 p
  const pF = (F, d1, d2) => (F <= 0 ? 1 : ibeta(d2 / (d2 + d1 * F), d2 / 2, d1 / 2));
  const pChi2 = (x, df) => gammaQ(df / 2, x / 2);

  function pairedT(x, y) {
    const d = []; for (let i = 0; i < x.length; i++) { const a = Number(x[i]), b = Number(y[i]); if (!isNaN(a) && !isNaN(b) && x[i] !== "" && y[i] !== "") d.push(a - b); }
    const n = d.length; if (n < 2) return { n, t: NaN, df: NaN, p: NaN, dz: NaN, mdiff: NaN };
    const m = mean(d), s = sd(d); const t = s === 0 ? (m === 0 ? 0 : Infinity) : m / (s / Math.sqrt(n));
    return { n, t, df: n - 1, p: isFinite(t) ? pT2(t, n - 1) : 0, dz: s === 0 ? NaN : m / s, mdiff: m };
  }

  // 2×2 参加者内分散分析。cells: [{a1b1,a1b2,a2b1,a2b2}]（欠損のある人は除外）
  function rmAnova2x2(cells) {
    const ok = cells.filter((c) => ["a1b1", "a1b2", "a2b1", "a2b2"].every((k) => c[k] !== "" && c[k] !== null && c[k] !== undefined && !isNaN(c[k]))).map((c) => ({ a1b1: +c.a1b1, a1b2: +c.a1b2, a2b1: +c.a2b1, a2b2: +c.a2b2 }));
    const n = ok.length;
    const eff = (f) => {
      const v = ok.map(f); const m = mean(v), s2 = variance(v);
      const F = s2 === 0 ? (m === 0 ? 0 : Infinity) : (n * m * m) / s2;
      return { F, df1: 1, df2: n - 1, p: isFinite(F) ? pF(F, 1, n - 1) : 0, eta2p: isFinite(F) ? F / (F + n - 1) : 1 };
    };
    return {
      n,
      A: eff((c) => c.a1b1 + c.a1b2 - c.a2b1 - c.a2b2),
      B: eff((c) => c.a1b1 + c.a2b1 - c.a1b2 - c.a2b2),
      AB: eff((c) => c.a1b1 - c.a1b2 - c.a2b1 + c.a2b2),
      simpleA_b1: pairedT(ok.map((c) => c.a1b1), ok.map((c) => c.a2b1)),
      simpleA_b2: pairedT(ok.map((c) => c.a1b2), ok.map((c) => c.a2b2)),
      simpleB_a1: pairedT(ok.map((c) => c.a1b1), ok.map((c) => c.a1b2)),
      simpleB_a2: pairedT(ok.map((c) => c.a2b1), ok.map((c) => c.a2b2)),
      means: Object.fromEntries(["a1b1", "a1b2", "a2b1", "a2b2"].map((k) => [k, { m: mean(ok.map((c) => c[k])), sd: sd(ok.map((c) => c[k])) }])),
    };
  }

  // コクランのQ検定。mat: 参加者×条件の0/1
  function cochranQ(mat) {
    const rows = mat.filter((r) => r.every((v) => v === 0 || v === 1));
    const k = rows[0] ? rows[0].length : 0, n = rows.length;
    if (n < 2 || k < 2) return { Q: NaN, df: k - 1, p: NaN, n };
    const Cj = Array.from({ length: k }, (_, j) => rows.reduce((p, r) => p + r[j], 0));
    const Ri = rows.map((r) => r.reduce((p, c) => p + c, 0));
    const N = Ri.reduce((p, c) => p + c, 0);
    const den = k * N - Ri.reduce((p, c) => p + c * c, 0);
    const Q = den === 0 ? 0 : ((k - 1) * (k * Cj.reduce((p, c) => p + c * c, 0) - N * N)) / den;
    return { Q, df: k - 1, p: den === 0 ? 1 : pChi2(Q, k - 1), n };
  }

  // クロンバックのα。items: 項目ごとの配列（同じ人の並び）
  function cronbachAlpha(items) {
    const n = items[0].length, k = items.length;
    const rows = []; for (let i = 0; i < n; i++) { const r = items.map((it) => Number(it[i])); if (r.every((v) => !isNaN(v)) && items.every((it) => it[i] !== "")) rows.push(r); }
    if (rows.length < 3) return { alpha: NaN, n: rows.length, k };
    const itemVar = Array.from({ length: k }, (_, j) => variance(rows.map((r) => r[j]))).reduce((p, c) => p + c, 0);
    const totVar = variance(rows.map((r) => r.reduce((p, c) => p + c, 0)));
    return { alpha: (k / (k - 1)) * (1 - itemVar / totVar), n: rows.length, k };
  }

  function pearson(x, y) {
    const pr = []; for (let i = 0; i < x.length; i++) if (x[i] !== "" && y[i] !== "" && !isNaN(x[i]) && !isNaN(y[i])) pr.push([+x[i], +y[i]]);
    const n = pr.length; if (n < 3) return { r: NaN, p: NaN, n };
    const mx = mean(pr.map((p) => p[0])), my = mean(pr.map((p) => p[1]));
    let sxy = 0, sxx = 0, syy = 0; pr.forEach(([a, b]) => { sxy += (a - mx) * (b - my); sxx += (a - mx) ** 2; syy += (b - my) ** 2; });
    const r = sxy / Math.sqrt(sxx * syy); const t = r * Math.sqrt((n - 2) / (1 - r * r));
    return { r, p: pT2(t, n - 2), n };
  }

  // 最小二乗の重回帰。X: 行列（切片は自動で付与）、names: 説明変数名
  function ols(y, X, names) {
    const rows = []; for (let i = 0; i < y.length; i++) { const r = X[i].map(Number); if (y[i] !== "" && !isNaN(y[i]) && r.every((v) => !isNaN(v))) rows.push([+y[i], [1, ...r]]); }
    const n = rows.length, p = names.length + 1; if (n <= p + 1) return null;
    const XtX = Array.from({ length: p }, () => Array(p).fill(0)), Xty = Array(p).fill(0);
    rows.forEach(([yy, xx]) => { for (let a = 0; a < p; a++) { Xty[a] += xx[a] * yy; for (let b = 0; b < p; b++) XtX[a][b] += xx[a] * xx[b]; } });
    const inv = invert(XtX); if (!inv) return null;
    const beta = inv.map((r) => r.reduce((s, v, j) => s + v * Xty[j], 0));
    let sse = 0, sst = 0; const my = mean(rows.map((r) => r[0]));
    rows.forEach(([yy, xx]) => { const f = xx.reduce((s, v, j) => s + v * beta[j], 0); sse += (yy - f) ** 2; sst += (yy - my) ** 2; });
    const df = n - p, s2 = sse / df;
    const coef = beta.map((b, j) => { const se = Math.sqrt(s2 * inv[j][j]); const t = b / se; return { name: j ? names[j - 1] : "(切片)", b, se, t, p: pT2(t, df) }; });
    const r2 = 1 - sse / sst;
    return { n, df, r2, adjR2: 1 - (1 - r2) * (n - 1) / df, coef };
  }
  function invert(M) {
    const n = M.length, A = M.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
    for (let c = 0; c < n; c++) {
      let piv = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
      if (Math.abs(A[piv][c]) < 1e-12) return null; [A[c], A[piv]] = [A[piv], A[c]];
      const d = A[c][c]; for (let j = 0; j < 2 * n; j++) A[c][j] /= d;
      for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c]; for (let j = 0; j < 2 * n; j++) A[r][j] -= f * A[c][j]; }
    }
    return A.map((r) => r.slice(n));
  }

  function fmtP(p) { if (isNaN(p)) return "—"; return p < 0.001 ? "p < .001" : "p = " + p.toFixed(3).replace(/^0/, ""); }
  function f2(x, d) { return x === null || x === undefined || isNaN(x) ? "—" : Number(x).toFixed(d ?? 2); }

  window.Stats = { mean, sd, variance, lgamma, ibeta, gammaQ, pT2, pF, pChi2, pairedT, rmAnova2x2, cochranQ, cronbachAlpha, pearson, ols, fmtP, f2 };
})();
