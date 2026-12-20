/* 分析ページの本体 */
(function () {
  const St = window.Stats, Cm = window.Common, C = window.CONFIG;
  const $ = (id) => document.getElementById(id);
  const f2 = St.f2, fp = St.fmtP;
  const COND = { 1: "① UGC×フックあり", 2: "② UGC×フックなし", 3: "③ 公式×フックあり", 4: "④ 公式×フックなし" };
  const COLORS = { 1: "#E4572E", 2: "#F2A18A", 3: "#1F2A44", 4: "#8A94A6" };
  let csvRows = null;

  let sheetSessions = null;
  Common.Auth.gate((tok) => { if (!tok) { const o = document.querySelector('#src option[value="sheet"]'); if (o) o.remove(); } });
  $("src").addEventListener("change", () => {
    $("simOpts").classList.toggle("hidden", $("src").value !== "sim");
    $("csvFile").classList.toggle("hidden", $("src").value !== "csv");
  });
  $("csvFile").addEventListener("change", async (e) => { const f = e.target.files[0]; if (f) csvRows = Cm.parseCSV(await f.text()); });
  $("run").addEventListener("click", run);

  const NUMS = ["pid", "group", "position", "pattern", "feed_position", "skipped", "completed", "early_exit_3s", "watch_time_sec", "watch_ratio", "stall_count", "av1", "av2", "av3", "av4", "av_mean", "im_friendly", "im_refined", "im_fluency", "im_clear", "im_mean", "pi1", "pi2", "pi3", "pi_mean", "mc_ugc", "mc_hook", "flavor_pref", "baseline_skip_rate", "baseline_watch_ratio", "test_mode", "simulated"];
  function norm(rows) { return rows.map((r) => { const o = { ...r }; NUMS.forEach((k) => (o[k] = r[k] === "" || r[k] === undefined || r[k] === null ? null : Number(r[k]))); return o; }); }

  function getRows() {
    const src = $("src").value;
    let sessions;
    if (src === "sheet") { sessions = (sheetSessions || []).filter((s) => s.status === "complete" && !s.test_mode && !s.simulated); return { rows: norm(Cm.longRows(sessions)), sim: false }; }
    if (src === "csv") return { rows: csvRows ? norm(csvRows) : [], sim: csvRows ? csvRows.some((r) => r.simulated === "1") : false };
    if (src === "sim") sessions = Sim.generate({ n: +$("simN").value, effect: $("simEff").value, order: $("simOrder").value, seed: +$("simSeed").value });
    else sessions = Cm.Store.all().filter((s) => s.status === "complete" && (src === "real" ? !s.test_mode && !s.simulated : s.test_mode || s.simulated));
    return { rows: norm(Cm.longRows(sessions)), sim: src === "sim" || sessions.some((s) => s.simulated) };
  }

  // 人×条件の表
  function byPerson(rows, key, filter) {
    const m = new Map();
    rows.forEach((r) => {
      if (filter && !filter(r)) return;
      if (!m.has(r.session_id)) m.set(r.session_id, {});
      m.get(r.session_id)["p" + r.pattern] = r[key];
    });
    return [...m.values()].map((o) => ({ a1b1: o.p1, a1b2: o.p2, a2b1: o.p3, a2b2: o.p4 }));
  }

  function anovaBlock(title, rows, key, opts) {
    opts = opts || {};
    const res = St.rmAnova2x2(byPerson(rows, key, opts.filter));
    const M = res.means, eff = (e) => `F(1, ${e.df2}) = ${f2(e.F)}, ${fp(e.p)}, η²p = ${f2(e.eta2p)}`;
    const dir = (a, b) => (a > b ? "高い" : "低い");
    const read = [];
    const mA1 = (M.a1b1.m + M.a1b2.m) / 2, mA2 = (M.a2b1.m + M.a2b2.m) / 2, mB1 = (M.a1b1.m + M.a2b1.m) / 2, mB2 = (M.a1b2.m + M.a2b2.m) / 2;
    read.push(res.A.p < 0.05 ? `演者の主効果が有意：UGC風（${f2(mA1)}）は企業公式風（${f2(mA2)}）より${dir(mA1, mA2)}。` : `演者の主効果は有意でない（UGC風 ${f2(mA1)}、企業公式風 ${f2(mA2)}）。`);
    read.push(res.B.p < 0.05 ? `フックの主効果が有意：フックあり（${f2(mB1)}）はなし（${f2(mB2)}）より${dir(mB1, mB2)}。` : `フックの主効果は有意でない（あり ${f2(mB1)}、なし ${f2(mB2)}）。`);
    read.push(res.AB.p < 0.05 ? `交互作用が有意：フックの効果は、UGC風で ${f2(M.a1b1.m - M.a1b2.m)}、企業公式風で ${f2(M.a2b1.m - M.a2b2.m)}（あり−なし）。` : "交互作用は有意でない。");
    return {
      res,
      html: `<h3>${title}</h3>
      <div class="grid2"><div>
        <table class="data"><tr><th></th><th class="num">フックあり</th><th class="num">フックなし</th></tr>
          <tr><td>UGC風</td><td class="num">${f2(M.a1b1.m)} (${f2(M.a1b1.sd)})</td><td class="num">${f2(M.a1b2.m)} (${f2(M.a1b2.sd)})</td></tr>
          <tr><td>企業公式風</td><td class="num">${f2(M.a2b1.m)} (${f2(M.a2b1.sd)})</td><td class="num">${f2(M.a2b2.m)} (${f2(M.a2b2.sd)})</td></tr></table>
        <p class="note">平均（標準偏差）、n = ${res.n}</p>
        <table class="data"><tr><th>効果</th><th>検定</th></tr>
          <tr><td>演者（A）</td><td>${eff(res.A)}</td></tr><tr><td>フック（B）</td><td>${eff(res.B)}</td></tr><tr><td>A×B</td><td>${eff(res.AB)}</td></tr></table>
        <table class="data" style="margin-top:8px"><tr><th>単純主効果</th><th>検定（対応のある t）</th></tr>
          <tr><td>フックありでの演者差</td><td>t(${res.simpleA_b1.df}) = ${f2(res.simpleA_b1.t)}, ${fp(res.simpleA_b1.p)}</td></tr>
          <tr><td>フックなしでの演者差</td><td>t(${res.simpleA_b2.df}) = ${f2(res.simpleA_b2.t)}, ${fp(res.simpleA_b2.p)}</td></tr>
          <tr><td>UGC風でのフック差</td><td>t(${res.simpleB_a1.df}) = ${f2(res.simpleB_a1.t)}, ${fp(res.simpleB_a1.p)}</td></tr>
          <tr><td>企業公式風でのフック差</td><td>t(${res.simpleB_a2.df}) = ${f2(res.simpleB_a2.t)}, ${fp(res.simpleB_a2.p)}</td></tr></table>
      </div><div>${interactionSvg(M, opts.yLabel || title, opts.yMin, opts.yMax)}</div></div>
      <div class="readout">${read.join("<br>")}</div>`,
    };
  }

  function interactionSvg(M, yLabel, yMin, yMax) {
    const vals = [M.a1b1.m, M.a1b2.m, M.a2b1.m, M.a2b2.m].filter((v) => !isNaN(v));
    if (!vals.length) return "";
    const lo = yMin ?? Math.floor(Math.min(...vals) - 0.5), hi = yMax ?? Math.ceil(Math.max(...vals) + 0.5);
    const W = 360, H = 240, L = 50, R = 110, T = 20, B = 40;
    const x = (i) => L + (i === 0 ? 40 : W - L - R - 40 + 0) + (i === 0 ? 0 : 0);
    const xs = [L + 40, W - R - 20];
    const y = (v) => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
    const ticks = []; for (let i = 0; i <= 4; i++) ticks.push(lo + ((hi - lo) * i) / 4);
    const line = (a, b, col, lab) => `<polyline fill="none" stroke="${col}" stroke-width="2.5" points="${xs[0]},${y(a)} ${xs[1]},${y(b)}"/>
      <circle cx="${xs[0]}" cy="${y(a)}" r="4" fill="${col}"/><circle cx="${xs[1]}" cy="${y(b)}" r="4" fill="${col}"/>
      <text x="${xs[1] + 10}" y="${y(b) + 4}" font-size="12" fill="${col}">${lab}</text>`;
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${yLabel}の交互作用グラフ">
      ${ticks.map((t) => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" stroke="#EEF1F6"/><text x="${L - 6}" y="${y(t) + 4}" font-size="11" text-anchor="end" fill="#8A94A6">${f2(t, hi - lo <= 2 ? 2 : 1)}</text>`).join("")}
      ${line(M.a1b1.m, M.a1b2.m, "#E4572E", "UGC風")}${line(M.a2b1.m, M.a2b2.m, "#1F2A44", "企業公式風")}
      <text x="${xs[0]}" y="${H - 14}" font-size="12" text-anchor="middle" fill="#1F2A44">フックあり</text>
      <text x="${xs[1]}" y="${H - 14}" font-size="12" text-anchor="middle" fill="#1F2A44">フックなし</text>
      <text x="12" y="${T + (H - T - B) / 2}" font-size="11" fill="#8A94A6" transform="rotate(-90 12 ${T + (H - T - B) / 2})" text-anchor="middle">${yLabel}</text></svg>`;
  }

  // 視聴維持曲線：t 秒の時点でまだ見ている割合
  function retentionSvg(rows) {
    const W = 680, H = 300, L = 50, R = 150, T = 16, B = 40, D = C.adDurationSec;
    const x = (t) => L + ((W - L - R) * t) / D, y = (p) => T + (H - T - B) * (1 - p);
    let svg = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="条件別の視聴維持曲線">`;
    [0, 0.25, 0.5, 0.75, 1].forEach((p) => (svg += `<line x1="${L}" x2="${W - R}" y1="${y(p)}" y2="${y(p)}" stroke="#EEF1F6"/><text x="${L - 6}" y="${y(p) + 4}" font-size="11" text-anchor="end" fill="#8A94A6">${p * 100}%</text>`));
    for (let t = 0; t <= D; t += 3) svg += `<text x="${x(t)}" y="${H - 20}" font-size="11" text-anchor="middle" fill="#8A94A6">${t}秒</text>`;
    svg += `<line x1="${x(3)}" x2="${x(3)}" y1="${T}" y2="${H - B}" stroke="#C9D0DC" stroke-dasharray="4 3"/><text x="${x(3) + 4}" y="${T + 12}" font-size="11" fill="#8A94A6">フック区間の終わり</text>`;
    const ends = [];
    [1, 2, 3, 4].forEach((p) => {
      const rr = rows.filter((r) => r.pattern === p); if (!rr.length) return;
      const pts = []; for (let t = 0; t <= D + 1e-9; t += 0.25) { const still = rr.filter((r) => r.completed === 1 || r.watch_time_sec > t).length / rr.length; pts.push(`${x(Math.min(t, D))},${y(still)}`); }
      const last = rr.filter((r) => r.completed === 1).length / rr.length;
      svg += `<polyline fill="none" stroke="${COLORS[p]}" stroke-width="2.5" points="${pts.join(" ")}"/>`;
      ends.push({ p, yv: y(last), last });
    });
    ends.sort((a, b) => a.yv - b.yv); let prev = -99;
    ends.forEach((e) => { const yy = Math.max(e.yv + 4, prev + 15); prev = yy; svg += `<text x="${W - R + 8}" y="${yy}" font-size="12" fill="${COLORS[e.p]}">${COND[e.p]} ${Math.round(e.last * 100)}%</text>`; });
    return svg + `</svg>`;
  }

  function judge(parts) {
    const n = parts.filter(Boolean).length;
    return n === parts.length ? `<span class="badge ok">支持</span>` : n > 0 ? `<span class="badge part">一部支持</span>` : `<span class="badge no">不支持</span>`;
  }

  async function run() {
    if ($("src").value === "sheet" && !sheetSessions) {
      $("out").innerHTML = `<p class="note">スプレッドシートから読み込み中…</p>`;
      const r = await Cm.Auth.fetchSessions();
      if (!r.ok) { $("out").innerHTML = `<p class="warn">${r.error === "auth" ? "ログインの有効期限が切れました。再読み込みしてログインしてください。" : "スプレッドシートから読み込めませんでした。"}</p>`; return; }
      sheetSessions = r.sessions || [];
    }
    const { rows: all, sim } = getRows();
    const exN = $("exNoticed").checked, exS = $("exStall").checked, exR = $("exRecall").checked;
    let rows = all.filter((r) => r.status === undefined || r.status === "complete");
    if (exN) rows = rows.filter((r) => r.noticed !== "はっきりそう思った");
    const beh = exS ? rows.filter((r) => !(r.stall_count > 0)) : rows;
    const rateFilter = exR ? (r) => r.recall === "はい" : null;
    const persons = new Set(rows.map((r) => r.session_id)).size;
    const out = $("out");
    if (persons < 3) { out.innerHTML = `<p class="warn">分析できるデータが足りません（${persons}人）。参加者3人以上が必要です。</p>`; return; }

    let html = sim ? `<p class="simwarn">シミュレーション（仮想参加者）のデータです。動作確認・検出力の確認用で、結論には使えません。</p>` : "";
    html += `<p class="note">参加者 ${persons}人、試行 ${rows.length}件　作成：${new Date().toLocaleString("ja-JP")}</p>`;

    // ---- 行動データ ----
    const skipA = anovaBlock("スキップ率（0/1を人ごとに条件別に集計）", beh, "skipped", { yLabel: "スキップ率", yMin: 0, yMax: 1 });
    const earlyA = anovaBlock("3秒以内の離脱", beh, "early_exit_3s", { yLabel: "3秒以内離脱率", yMin: 0, yMax: 1 });
    const watchA = anovaBlock("視聴時間（秒）", beh, "watch_time_sec", { yLabel: "視聴時間（秒）", yMin: 0, yMax: C.adDurationSec });
    const avA = anovaBlock("広告回避（主観、1〜7）", rows, "av_mean", { yLabel: "広告回避", filter: rateFilter });
    const imA = anovaBlock("印象評価（1〜7）", rows, "im_mean", { yLabel: "印象評価", filter: rateFilter });
    const piA = anovaBlock("購買意図（1〜7）", rows, "pi_mean", { yLabel: "購買意図", filter: rateFilter });

    // ---- 仮説の判定 ----
    const M = (a) => a.res.means;
    const h1 = [avA.res.A.p < 0.05 && (M(avA).a1b1.m + M(avA).a1b2.m) < (M(avA).a2b1.m + M(avA).a2b2.m), piA.res.A.p < 0.05 && (M(piA).a1b1.m + M(piA).a1b2.m) > (M(piA).a2b1.m + M(piA).a2b2.m)];
    const h2 = [earlyA.res.B.p < 0.05 && (M(earlyA).a1b1.m + M(earlyA).a2b1.m) < (M(earlyA).a1b2.m + M(earlyA).a2b2.m), watchA.res.B.p < 0.05 && (M(watchA).a1b1.m + M(watchA).a2b1.m) > (M(watchA).a1b2.m + M(watchA).a2b2.m)];
    const best = (a, low) => { const m = M(a); const v = [m.a1b1.m, m.a1b2.m, m.a2b1.m, m.a2b2.m]; return low ? v[0] === Math.min(...v) : v[0] === Math.max(...v); };
    const h3 = [(avA.res.AB.p < 0.05 || piA.res.AB.p < 0.05), best(avA, true) && best(piA, false)];
    html += `<h2>1. 仮説の判定</h2><table class="data">
      <tr><th>仮説</th><th>判定</th><th>根拠</th></tr>
      <tr><td>H1 UGC風は回避が低く購買意図が高い</td><td>${judge(h1)}</td><td>広告回避の演者主効果 ${fp(avA.res.A.p)}／購買意図の演者主効果 ${fp(piA.res.A.p)}（どちらも方向も確認）</td></tr>
      <tr><td>H2 フックありは3秒以内の離脱が少ない</td><td>${judge(h2)}</td><td>3秒以内離脱のフック主効果 ${fp(earlyA.res.B.p)}／視聴時間のフック主効果 ${fp(watchA.res.B.p)}</td></tr>
      <tr><td>H3 UGC風×フックありが最も効果大</td><td>${judge(h3)}</td><td>交互作用（回避 ${fp(avA.res.AB.p)}、購買意図 ${fp(piA.res.AB.p)}）／①が回避最小かつ購買意図最大：${h3[1] ? "はい" : "いいえ"}</td></tr></table>
      <p class="note">判定は有意水準5%・予測した方向の両方を満たすかで機械的に出しています。考察では効果量と信頼区間もあわせて確認してください。</p>`;

    // ---- 操作チェック ----
    const pp = (key, a, b) => { const P = byPerson(rows, key); return St.pairedT(P.map((x) => (x[a[0]] + x[a[1]]) / 2), P.map((x) => (x[b[0]] + x[b[1]]) / 2)); };
    const mcU = pp("mc_ugc", ["a1b1", "a1b2"], ["a2b1", "a2b2"]), mcH = pp("mc_hook", ["a1b1", "a2b1"], ["a1b2", "a2b2"]);
    html += `<h2>2. 操作チェック</h2><table class="data"><tr><th>項目</th><th>比較</th><th class="num">差</th><th>対応のある t 検定</th><th class="num">効果量 dz</th></tr>
      <tr><td>一般の人が投稿した動画のように見えた</td><td>UGC風 − 企業公式風</td><td class="num">${f2(mcU.mdiff)}</td><td>t(${mcU.df}) = ${f2(mcU.t)}, ${fp(mcU.p)}</td><td class="num">${f2(mcU.dz)}</td></tr>
      <tr><td>最初の数秒で引きつけられた</td><td>フックあり − なし</td><td class="num">${f2(mcH.mdiff)}</td><td>t(${mcH.df}) = ${f2(mcH.t)}, ${fp(mcH.p)}</td><td class="num">${f2(mcH.dz)}</td></tr></table>
      <div class="readout">${mcU.p < 0.05 && mcU.mdiff > 0 ? "演者の操作は意図どおり知覚されている。" : "演者の操作が意図どおり知覚されていない可能性がある。"}${mcH.p < 0.05 && mcH.mdiff > 0 ? "フックの操作も意図どおり。" : "フックの操作が意図どおり知覚されていない可能性がある。"}</div>`;

    // ---- 信頼性 ----
    const col = (k) => rows.map((r) => (r[k] === null ? "" : r[k]));
    const aAv = St.cronbachAlpha(["av1", "av2", "av3", "av4"].map(col)), aPi = St.cronbachAlpha(["pi1", "pi2", "pi3"].map(col)), aIm = St.cronbachAlpha(["im_friendly", "im_refined", "im_fluency", "im_clear"].map(col));
    html += `<h2>3. 尺度の信頼性（クロンバックのα、全試行）</h2><table class="data"><tr><th>尺度</th><th class="num">項目数</th><th class="num">α</th></tr>
      <tr><td>広告回避</td><td class="num">4</td><td class="num">${f2(aAv.alpha)}</td></tr><tr><td>購買意図</td><td class="num">3</td><td class="num">${f2(aPi.alpha)}</td></tr><tr><td>印象評価（参考）</td><td class="num">4</td><td class="num">${f2(aIm.alpha)}</td></tr></table>
      <p class="note">印象評価は性質の違う項目（親しみ・洗練・流暢性・わかりやすさ）を含むため、αが低くても項目ごとの分析を優先します。</p>`;

    // ---- 行動データ ----
    const tab = [1, 2, 3, 4].map((p) => { const rr = beh.filter((r) => r.pattern === p); const m = (k) => St.mean(rr.map((r) => r[k])); return `<tr><td style="color:${COLORS[p]};font-weight:700">${COND[p]}</td><td class="num">${rr.length}</td><td class="num">${f2(m("skipped") * 100, 1)}%</td><td class="num">${f2(m("early_exit_3s") * 100, 1)}%</td><td class="num">${f2(m("watch_time_sec"))}</td></tr>`; }).join("");
    const mat = new Map(); beh.forEach((r) => { if (!mat.has(r.session_id)) mat.set(r.session_id, [null, null, null, null]); mat.get(r.session_id)[r.pattern - 1] = r.skipped; });
    const cq = St.cochranQ([...mat.values()]);
    html += `<h2>4. 行動データ（スキップ）</h2>
      <table class="data"><tr><th>条件</th><th class="num">試行</th><th class="num">スキップ率</th><th class="num">3秒以内の離脱</th><th class="num">平均視聴秒</th></tr>${tab}</table>
      <p class="note">コクランのQ検定（4条件のスキップ有無）：Q(${cq.df}) = ${f2(cq.Q)}, ${fp(cq.p)}, n = ${cq.n}</p>
      <h3>図　視聴維持曲線（t秒の時点でまだ見ている人の割合）</h3>${retentionSvg(beh)}
      ${skipA.html}${earlyA.html}${watchA.html}
      <p class="note">0/1データの分散分析は近似です。本番ではロジスティック混合モデル（analysis.R）の結果を主に報告してください。</p>`;

    // ---- 主観評価 ----
    html += `<h2>5. 主観評価（2×2反復測定分散分析）</h2>${avA.html}${imA.html}${piA.html}`;
    ["im_friendly", "im_fluency"].forEach((k) => (html += anovaBlock(k === "im_friendly" ? "親しみやすさ（1〜7）" : "処理流暢性（1〜7）", rows, k, { yLabel: k === "im_friendly" ? "親しみやすさ" : "処理流暢性", filter: rateFilter }).html));

    // ---- 相関 ----
    const vars = [["watch_time_sec", "視聴時間"], ["av_mean", "広告回避"], ["im_friendly", "親しみやすさ"], ["im_fluency", "処理流暢性"], ["pi_mean", "購買意図"]];
    html += `<h2>6. 相関（全試行）</h2><table class="data"><tr><th></th>${vars.map((v) => `<th class="num">${v[1]}</th>`).join("")}</tr>` +
      vars.map((a, i) => `<tr><td>${a[1]}</td>${vars.map((b, j) => { if (j >= i) return `<td class="num">${j === i ? "—" : ""}</td>`; const r = St.pearson(col(a[0]), col(b[0])); return `<td class="num">${f2(r.r)}${r.p < 0.05 ? "*" : ""}</td>`; }).join("")}</tr>`).join("") +
      `</table><p class="note">* p < .05。同じ人の試行を独立とみなした参考値です。</p>`;

    // ---- 重回帰 ----
    const rr = rows.filter((r) => (rateFilter ? rateFilter(r) : true));
    const X = (r, extra) => [r.performer === "ugc" ? 1 : 0, r.hook === "yes" ? 1 : 0, (r.performer === "ugc" ? 1 : 0) * (r.hook === "yes" ? 1 : 0), ...extra(r)];
    const y = rr.map((r) => r.pi_mean ?? "");
    const m1 = St.ols(y, rr.map((r) => X(r, () => [])), ["UGC風", "フックあり", "UGC風×フックあり"]);
    const m1b = St.ols(y, rr.map((r) => X(r, (q) => [q.flavor_pref ?? NaN])), ["UGC風", "フックあり", "UGC風×フックあり", "味の好み"]);
    const m2 = St.ols(y, rr.map((r) => X(r, (q) => [q.av_mean ?? NaN, q.im_friendly ?? NaN, q.im_fluency ?? NaN, q.watch_time_sec ?? NaN])), ["UGC風", "フックあり", "UGC風×フックあり", "広告回避", "親しみやすさ", "処理流暢性", "視聴時間"]);
    const regTable = (m, t) => !m ? `<p class="note">${t}：データ不足で推定できません。</p>` : `<h3>${t}（R² = ${f2(m.r2)}、調整済R² = ${f2(m.adjR2)}、n = ${m.n}）</h3><table class="data"><tr><th>変数</th><th class="num">B</th><th class="num">SE</th><th class="num">t</th><th>p</th></tr>${m.coef.map((c) => `<tr><td>${c.name}</td><td class="num">${f2(c.b)}</td><td class="num">${f2(c.se)}</td><td class="num">${f2(c.t)}</td><td>${fp(c.p)}</td></tr>`).join("")}</table>`;
    html += `<h2>7. 重回帰分析（目的変数：購買意図）</h2>${regTable(m1, "モデル1：条件のみ")}${regTable(m1b, "モデル1b：味の好みで調整")}${regTable(m2, "モデル2：心理・行動指標を追加")}
      <p class="note">同じ人の4試行を独立とみなした探索的な分析です。標準誤差は過小になりやすいため、本番では参加者をランダム効果に入れた混合モデル（analysis.R）を使ってください。</p>`;

    // ---- 順序効果 ----
    const pos = [1, 2, 3, 4].map((k) => { const r2 = rows.filter((r) => r.position === k); const m = (kk) => St.mean(r2.map((r) => r[kk])); return `<tr><td>${k}本目の広告</td><td class="num">${r2.length}</td><td class="num">${f2(m("skipped") * 100, 1)}%</td><td class="num">${f2(m("watch_time_sec"))}</td><td class="num">${f2(m("av_mean"))}</td><td class="num">${f2(m("pi_mean"))}</td></tr>`; }).join("");
    const pt = (k) => { const P = new Map(); rows.forEach((r) => { if (!P.has(r.session_id)) P.set(r.session_id, {}); P.get(r.session_id)[r.position] = r[k]; }); const v = [...P.values()]; return St.pairedT(v.map((o) => o[1]), v.map((o) => o[4])); };
    const ps = pt("skipped"), ppi = pt("pi_mean");
    html += `<h2>8. 順序効果の確認</h2><table class="data"><tr><th>提示順</th><th class="num">試行</th><th class="num">スキップ率</th><th class="num">視聴秒</th><th class="num">広告回避</th><th class="num">購買意図</th></tr>${pos}</table>
      <p class="note">1本目と4本目の比較：スキップ t(${ps.df}) = ${f2(ps.t)}, ${fp(ps.p)}／購買意図 t(${ppi.df}) = ${f2(ppi.t)}, ${fp(ppi.p)}。ラテン方格で順序は条件間に釣り合っているため、順序の差があっても条件比較は偏りません。</p>`;

    out.innerHTML = html;
  }
})();
