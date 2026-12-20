/* =========================================================
 * 仮想参加者（シミュレーション）
 * 本番データと同じ形のセッションを作る。結論には使えない（動作確認・検出力の確認用）
 * 効果：none / small / medium / large（演者・フックそれぞれの効果量の目安）
 * ========================================================= */
(function () {
  const C = window.CONFIG;
  function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const EFFECT = { none: 0, small: 0.2, medium: 0.5, large: 0.8 };

  function generate(opts) {
    const n = opts.n || 40, d = EFFECT[opts.effect || "medium"], rnd = mulberry32(opts.seed || 1);
    const norm = () => { let u = 0, v = 0; while (u === 0) u = rnd(); while (v === 0) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, Math.round(x)));
    const sig = (x) => 1 / (1 + Math.exp(-x));
    const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const out = [];
    for (let i = 0; i < n; i++) {
      const pid = (opts.startId || 1) + i;
      const group = ((pid - 1) % 4) + 1;
      const order = opts.order === "random" ? shuffle([1, 2, 3, 4]) : C.latinSquare[group];
      const u = norm();            // その人の「飛ばしやすさ」
      const taste = Object.fromEntries(C.patterns.map((p) => [p.flavor, clamp(3 + norm() * 1.1, 1, 5)]));
      const fill = shuffle(C.fillers);
      const feed = []; let ai = 0, fi = 0;
      for (let pos = 1; pos <= C.feed.totalItems; pos++) {
        if (C.feed.adPositions.includes(pos)) {
          const want = order[ai++];
          const p = C.patterns.find((x) => x.pattern === want);
          const A = p.performer === "ugc" ? 0.5 : -0.5, B = p.hook === "yes" ? 0.5 : -0.5;
          const interest = d * 2 * A + d * 2 * B + d * 1.2 * (A * B * 2) + 0.25 * (taste[p.flavor] - 3) - 0.6 * u + norm() * 0.8;
          const skipP = sig(0.3 - 1.1 * interest);
          const skipped = rnd() < skipP;
          const early = p.hook === "yes" ? 0.25 : 0.25 + d * 0.5;
          let wt = skipped ? (rnd() < early ? 0.4 + rnd() * 2.5 : 3 + rnd() * 11) : C.adDurationSec;
          feed.push({ feed_position: pos, kind: "ad", item_id: `p${p.pattern}`, pattern: p.pattern, stimulus: "sim", duration_sec: C.adDurationSec,
            watch_time_sec: wt, watch_ratio: wt / C.adDurationSec, wall_time_sec: wt + 0.1, gesture_start_sec: skipped ? Math.max(0, wt - 0.15) : null,
            skipped, completed: !skipped, time_up: false, stall_count: 0, hidden_count: 0, _interest: interest });
        } else {
          const f = fill[fi++];
          const sk = rnd() < sig(-0.2 + 0.9 * u);
          const wt = sk ? 0.5 + rnd() * (f.durationSec - 1) : f.durationSec;
          feed.push({ feed_position: pos, kind: "filler", item_id: f.id, pattern: null, stimulus: "sim", duration_sec: f.durationSec, watch_time_sec: wt, watch_ratio: wt / f.durationSec,
            wall_time_sec: wt + 0.1, gesture_start_sec: sk ? wt - 0.1 : null, skipped: sk, completed: !sk, time_up: false, stall_count: 0, hidden_count: 0 });
        }
      }
      const ratings = {};
      feed.filter((f) => f.kind === "ad").forEach((f) => {
        const p = C.patterns.find((x) => x.pattern === f.pattern), I = f._interest;
        const ugc = p.performer === "ugc", hook = p.hook === "yes";
        const r = { recall: f.watch_time_sec > 2 ? (rnd() < 0.85 ? "はい" : "わからない") : (rnd() < 0.5 ? "いいえ" : "わからない") };
        ["av1", "av2", "av3", "av4"].forEach((k) => (r[k] = clamp(4 - 0.9 * I + norm() * 0.9, 1, 7)));
        ["pi1", "pi2", "pi3"].forEach((k) => (r[k] = clamp(3.6 + 0.9 * I + norm() * 0.9, 1, 7)));
        r.im_friendly = clamp(4 + (ugc ? 1 : -0.5) * (0.4 + d) + 0.4 * I + norm(), 1, 7);
        r.im_refined = clamp(4 + (ugc ? -0.6 : 0.8) + norm(), 1, 7);
        r.im_fluency = clamp(4 + (hook ? 0.4 + d : 0) + 0.4 * I + norm(), 1, 7);
        r.im_clear = clamp(4 + 0.3 * I + norm(), 1, 7);
        r.mc_ugc = clamp(ugc ? 5.4 + norm() : 2.6 + norm(), 1, 7);
        r.mc_hook = clamp(hook ? 5 + norm() : 3 + norm(), 1, 7);
        r.rating_time_sec = 25 + rnd() * 30;
        ratings[f.pattern] = r;
        delete f._interest;
      });
      const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
      out.push({
        session_id: `SIM${pid}-${opts.seed || 1}`, pid, group, test_mode: true, simulated: true, sim_effect: opts.effect, status: "complete", rating_mode: "after_feed",
        started_at: new Date().toISOString(), finished_at: new Date().toISOString(), consent_final: true,
        pre: { gender: pick(["男性", "女性"]), grade: pick(["1年", "2年", "3年", "4年"]), sns: ["TikTok", "Instagram"], short_video_time: pick(["30分〜1時間", "1〜2時間", "2〜3時間"]) },
        practice_watch_sec: 1 + rnd() * 3, feed, feed_seconds: feed.reduce((p, f) => p + f.wall_time_sec, 0), ratings,
        post: { pref: taste, habit_skip: pick(["ほぼ毎回すぐ飛ばす", "よく飛ばす", "半分くらい見る"]), noticed: rnd() < 0.15 ? "はっきりそう思った" : pick(["まったく思わなかった", "少し思った"]) },
        order_override: opts.order === "random" ? order : null,
      });
    }
    return out;
  }
  window.Sim = { generate };
})();
