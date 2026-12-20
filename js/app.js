/* =========================================================
 * 実験本体（参加者画面）
 * 流れ：セットアップ → 説明と同意 → 事前アンケート → 見方の説明 → 練習
 *       → フィード（通常8本＋広告4本） → 広告ごとの評価 → 事後アンケート → デブリーフィング → 終了
 * ========================================================= */
(function () {
  const C = window.CONFIG, S = window.Stimuli, Common = window.Common;
  const Q = new URLSearchParams(location.search);
  const TEST = Q.get("test") === "1";
  const AUTO = Q.get("auto") === "1";
  const SHORT = TEST && Q.get("real") !== "1" ? 3 : 0; // テストモードは3秒の仮動画
  const app = document.getElementById("app");
  const abortBtn = document.getElementById("abortBtn");

  let session = null;
  let leaving = false;

  // ---------- 小物 ----------
  const h = (html) => { const d = document.createElement("div"); d.innerHTML = html.trim(); return d.firstElementChild; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const rnd = (a, b) => a + Math.random() * (b - a);
  function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function save() { if (session) { session.updated_at = new Date().toISOString(); Common.Store.upsert(session); } }
  function show(el) { app.innerHTML = ""; app.appendChild(el); window.scrollTo(0, 0); }
  function showAbort(on) { abortBtn.classList.toggle("hidden", !on); }

  // 戻る操作の無効化と、再読み込み時の確認
  history.pushState(null, "", location.href);
  window.addEventListener("popstate", () => history.pushState(null, "", location.href));
  window.addEventListener("beforeunload", (e) => { if (session && session.status === "partial" && !leaving && !AUTO) { e.preventDefault(); e.returnValue = ""; } });

  abortBtn.addEventListener("click", () => {
    if (!confirm("調査をやめますか？ ここまでの回答はすべて削除されます。")) return;
    if (session) Common.Store.remove(session.session_id);
    session = null;
    showAbort(false);
    show(h(`<section class="screen"><h1>調査を中止しました</h1><p>ここまでの回答は削除しました。ご協力ありがとうございました。この画面を閉じてください。</p></section>`));
  });

  // ---------- 質問の部品 ----------
  function optGroup(q, value, onChange) {
    const wrap = h(`<div class="field"><div class="q">${esc(q.label)}</div><div class="opts"></div></div>`);
    const box = wrap.querySelector(".opts");
    let cur = q.type === "multi" ? (value || []) : value;
    q.options.forEach((o) => {
      const b = h(`<span class="opt" role="button" tabindex="0">${esc(o)}</span>`);
      const sync = () => b.classList.toggle("on", q.type === "multi" ? cur.includes(o) : cur === o);
      b.addEventListener("click", () => {
        if (q.type === "multi") cur = cur.includes(o) ? cur.filter((x) => x !== o) : [...cur, o];
        else cur = o;
        box.querySelectorAll(".opt").forEach((x) => x.dispatchEvent(new Event("sync")));
        onChange(cur);
      });
      b.addEventListener("sync", sync); sync();
      box.appendChild(b);
    });
    return wrap;
  }
  function scale(n, labelL, labelR, onChange) {
    const wrap = h(`<div><div class="scale7" style="grid-template-columns:repeat(${n},1fr)"></div><div class="scale-ends"><span>${esc(labelL)}</span><span>${esc(labelR)}</span></div></div>`);
    const g = wrap.querySelector(".scale7");
    for (let i = 1; i <= n; i++) {
      const b = h(`<span class="pt" role="button" tabindex="0">${i}</span>`);
      b.addEventListener("click", () => { g.querySelectorAll(".pt").forEach((x) => x.classList.remove("on")); b.classList.add("on"); onChange(i); });
      g.appendChild(b);
    }
    return wrap;
  }

  // ---------- 1. セットアップ（研究者） ----------
  function stepSetup() {
    const warns = [];
    if (location.protocol === "file:") warns.push("ファイルを直接開いています。動画ファイルは使わず、仮動画で動きます。本番はWebに公開したURLで実施してください。");
    if (!Common.Store.available()) warns.push("この環境では回答を保存できません（プライベートモード等）。通常のブラウザで開いてください。");
    if (!C.endpoint) warns.push("送信先（Googleスプレッドシート）が未設定です。回答はこの端末内にだけ保存されます。");
    else if (window.__configSource === "cache") warns.push("スプレッドシートに接続できなかったため、前回読み込んだ設定・動画URLを使っています。");
    else if (window.__configSource === "file") warns.push("スプレッドシートの設定・動画URLを読み込めませんでした。config.js の設定で動きます。");
    if (C.endpoint && window.__configSource === "sheet") warns.push(`スプレッドシートから設定を読み込みました（動画URL登録済み：広告 ${C.patterns.filter((p) => /^https?:/.test(p.file)).length}/4本、通常投稿 ${C.fillers.filter((f) => /^https?:/.test(f.file)).length}/8本）。`);
    const el = h(`<section class="screen">
      <h1>実験のセットアップ</h1>
      <p class="note">研究者が入力してから、参加者に端末を渡してください。</p>
      ${warns.map((w) => `<div class="warn">${esc(w)}</div>`).join("")}
      ${TEST ? `<div class="warn">テストモードです（動画は3秒、データに test_mode=1 が付きます）。</div>` : ""}
      <div class="field"><label for="pid">参加者ID（1以上の整数）</label><input id="pid" type="number" min="1" inputmode="numeric"></div>
      <div class="card" id="grpInfo">IDを入力すると提示順のグループが決まります。</div>
      <button class="btn" id="go" disabled>開始する</button>
      <p class="note" style="margin-top:18px">データの書き出しは <a href="admin.html">管理画面</a> から。</p>
    </section>`);
    const pid = el.querySelector("#pid"), go = el.querySelector("#go"), info = el.querySelector("#grpInfo");
    const upd = () => {
      const n = parseInt(pid.value, 10);
      const ok = n >= 1;
      go.disabled = !ok;
      if (ok) { const g = groupOf(n); info.textContent = `グループ G${g}：広告の順番 ${C.latinSquare[g].map((p) => "①②③④"[p - 1]).join(" → ")}`; }
    };
    pid.addEventListener("input", upd);
    go.addEventListener("click", () => start(parseInt(pid.value, 10)));
    show(el);
    if (AUTO) { pid.value = String(Math.floor(rnd(1, 999))); upd(); setTimeout(() => go.click(), 200); }
  }
  function groupOf(n) { const f = parseInt(Q.get("group"), 10); return f >= 1 && f <= 4 ? f : ((n - 1) % 4) + 1; }

  function start(pid) {
    const g = groupOf(pid);
    session = {
      session_id: `${pid}-${Date.now().toString(36)}`,
      pid, group: g, test_mode: TEST, status: "partial", rating_mode: C.feed.enabled ? "after_feed" : "each",
      started_at: new Date().toISOString(), user_agent: navigator.userAgent,
      screen: `${window.innerWidth}x${window.innerHeight}`, video_source: S.useFiles() ? "file_or_fallback" : "storyboard",
      pre: {}, feed: [], ratings: {}, post: {},
    };
    save();
    stepConsent();
  }

  // ---------- 2. 説明と同意 ----------
  function stepConsent() {
    showAbort(true);
    const el = h(`<section class="screen">
      <h1>${esc(C.studyTitle)}</h1>
      <p>この調査では、スマートフォンでショート動画をいくつか見ていただき、そのあと簡単な質問に答えていただきます。所要時間は約${C.estimatedMinutes}分です。</p>
      <div class="card">
        <p><b>ご協力にあたって</b></p>
        <p>・参加は任意です。途中でやめたくなったら、画面左下の「調査をやめる」を押してください。その場で回答は削除されます。</p>
        <p>・回答は番号で管理し、お名前など個人を特定できる情報は記録しません。</p>
        <p>・結果は統計的に処理し、研究の目的にのみ使います。</p>
      </div>
      <p class="note">実施者：${esc(C.researcher)}　連絡先：${esc(C.contact)}</p>
      <button class="btn" id="agree">内容を理解し、参加に同意します</button>
      <button class="btn secondary" id="decline">参加しない</button>
    </section>`);
    el.querySelector("#agree").addEventListener("click", () => { session.consent_initial_at = new Date().toISOString(); save(); stepPre(); });
    el.querySelector("#decline").addEventListener("click", () => abortBtn.click());
    show(el);
    if (AUTO) setTimeout(() => el.querySelector("#agree").click(), 150);
  }

  // ---------- 3. 事前アンケート ----------
  function stepPre() {
    const el = h(`<section class="screen"><h1>はじめに、あなたについて教えてください</h1><div id="qs"></div><button class="btn" id="next" disabled>次へ</button></section>`);
    const qs = el.querySelector("#qs"), next = el.querySelector("#next");
    const ans = {};
    const check = () => { next.disabled = !C.pre.every((q) => q.type === "multi" ? (ans[q.key] || []).length > 0 : ans[q.key]); };
    C.pre.forEach((q) => qs.appendChild(optGroup(q, ans[q.key], (v) => { ans[q.key] = v; check(); })));
    next.addEventListener("click", () => { session.pre = ans; save(); stepHowto(); });
    show(el);
    if (AUTO) { el.querySelectorAll(".opts").forEach((b) => { const o = b.querySelectorAll(".opt"); o[Math.floor(Math.random() * o.length)].click(); }); setTimeout(() => next.click(), 150); }
  }

  // ---------- 4. 見方の説明 ----------
  function stepHowto() {
    const el = h(`<section class="screen">
      <h1>動画の見方</h1>
      <div class="card">
        <p>このあと、ふだんのSNSと同じように、縦型のショート動画が次々に流れます。</p>
        <p><b>興味がない動画は、遠慮なく飛ばしてください。</b>どこまで見たかで評価されることはありません。</p>
        <p>次の動画へは、画面を<b>上にスワイプ</b>して進みます（パソコンでは↓キーかマウスホイール）。最後まで見た動画は、自動で次に進みます。</p>
      </div>
      <p>音が出ます。音量を確認してから進んでください。まず、操作の練習をします。</p>
      <button class="btn" id="next">練習をはじめる</button>
    </section>`);
    el.querySelector("#next").addEventListener("click", stepPractice);
    show(el);
    if (AUTO) setTimeout(() => el.querySelector("#next").click(), 150);
  }

  // ---------- プレイヤー（練習とフィードで共用） ----------
  function playerShell() {
    return h(`<div class="player"><div class="frame">
      <div class="media"></div>
      <div class="side"><div>♡<small>いいね</small></div><div>💬<small>コメント</small></div><div>↗<small>シェア</small></div></div>
      <div class="overlay"><div><span class="acct"></span><span class="adlabel hidden"></span></div><div class="cap"></div></div>
      <div class="hint hidden"></div>
    </div></div>`);
  }

  // 1本を再生し、スワイプ（スキップ）か最後まで再生で終わる。結果を返す
  function playOne(shell, item, opts) {
    opts = opts || {};
    return new Promise(async (resolve) => {
      const media = shell.querySelector(".media");
      media.innerHTML = "";
      const acct = shell.querySelector(".acct"), cap = shell.querySelector(".cap"), lab = shell.querySelector(".adlabel"), hint = shell.querySelector(".hint");
      acct.textContent = "@" + item.account; cap.textContent = item.caption;
      lab.textContent = C.feed.adLabel; lab.classList.toggle("hidden", item.kind !== "ad");
      hint.classList.toggle("hidden", !opts.hint); hint.textContent = opts.hint || "";

      const player = await S.create(media, item, { loop: !!opts.loop, testShort: SHORT || 0 });
      let done = false, wallStart = null, gestureAt = null, hidden = 0, touchY = null, touchT = 0, mouseY = null;
      const rec = { stimulus: player.kind, duration_sec: player.duration };

      function finish(how) {
        if (done) return; done = true;
        const t = player.time();
        rec.watch_time_sec = how === "completed" ? player.duration : t;
        rec.watch_ratio = Math.min(1, rec.watch_time_sec / player.duration);
        rec.wall_time_sec = wallStart ? (performance.now() - wallStart) / 1000 : 0;
        rec.gesture_start_sec = how === "skipped" ? (gestureAt ?? t) : null;
        rec.skipped = how === "skipped"; rec.completed = how === "completed"; rec.time_up = how === "time_up";
        rec.stall_count = player.stallCount(); rec.hidden_count = hidden;
        cleanup(); player.destroy();
        resolve(rec);
      }
      function skip() { if (wallStart) finish("skipped"); }
      const onKey = (e) => { if (["ArrowDown", "PageDown", " "].includes(e.key)) { e.preventDefault(); gestureAt = player.time(); skip(); } };
      const onWheel = (e) => { if (e.deltaY > 30) { gestureAt = player.time(); skip(); } };
      const onTS = (e) => { touchY = e.touches[0].clientY; touchT = performance.now(); gestureAt = player.time(); };
      const onTE = (e) => { if (touchY === null) return; const dy = touchY - e.changedTouches[0].clientY; const v = dy / Math.max(1, performance.now() - touchT); touchY = null; if (dy > 60 || (dy > 25 && v > 0.5)) skip(); };
      const onMD = (e) => { mouseY = e.clientY; gestureAt = player.time(); };
      const onMU = (e) => { if (mouseY === null) return; const dy = mouseY - e.clientY; mouseY = null; if (dy > 60) skip(); };
      const onVis = () => { if (done) return; if (document.hidden) { hidden++; player.pause(); } else player.play().catch(() => {}); };
      function cleanup() {
        document.removeEventListener("keydown", onKey); shell.removeEventListener("wheel", onWheel);
        shell.removeEventListener("touchstart", onTS); shell.removeEventListener("touchend", onTE);
        shell.removeEventListener("mousedown", onMD); shell.removeEventListener("mouseup", onMU);
        document.removeEventListener("visibilitychange", onVis);
        if (item._timer) clearInterval(item._timer);
      }
      document.addEventListener("keydown", onKey); shell.addEventListener("wheel", onWheel, { passive: true });
      shell.addEventListener("touchstart", onTS, { passive: true }); shell.addEventListener("touchend", onTE);
      shell.addEventListener("mousedown", onMD); shell.addEventListener("mouseup", onMU);
      document.addEventListener("visibilitychange", onVis);
      player.on("ended", () => finish("completed"));
      player.on("playing", () => { if (!wallStart) wallStart = performance.now(); });
      if (opts.timeUp) item._timer = setInterval(() => { if (opts.timeUp()) finish("time_up"); }, 200);

      try { await player.play(); if (!wallStart) wallStart = performance.now(); }
      catch (e) {
        // 音声付き自動再生がブロックされたときだけ、タップで再生
        const tap = h(`<div class="tap">タップして再生</div>`);
        shell.querySelector(".frame").appendChild(tap);
        tap.addEventListener("click", async () => { tap.remove(); try { await player.play(); } catch (e2) { player.setMuted(true); await player.play(); } }, { once: true });
      }
      if (AUTO && opts.autoSkip !== undefined) {
        if (opts.autoSkip !== null) setTimeout(() => { gestureAt = player.time(); skip(); }, opts.autoSkip * 1000);
      }
    });
  }

  // ---------- 5. 練習 ----------
  async function stepPractice() {
    showAbort(false);
    const shell = playerShell(); show(shell);
    const rec = await playOne(shell, { kind: "practice", account: "practice", caption: "練習用の動画" }, { loop: true, hint: "上にスワイプして次へ進んでください", autoSkip: AUTO ? 0.8 : undefined });
    session.practice_watch_sec = rec.wall_time_sec; save();
    const el = h(`<section class="screen"><h1>練習はここまでです</h1><p>このあと本番の動画が流れます。ふだんSNSを見るときと同じように見てください。<b>興味がない動画は遠慮なく飛ばしてください。</b></p><button class="btn" id="next">はじめる</button></section>`);
    el.querySelector("#next").addEventListener("click", stepFeed);
    show(el); showAbort(true);
    if (AUTO) setTimeout(() => el.querySelector("#next").click(), 150);
  }

  // ---------- 6. フィード ----------
  function buildFeed() {
    const order = C.latinSquare[session.group];
    const fill = shuffle(C.fillers);
    const seq = []; let ai = 0, fi = 0;
    for (let pos = 1; pos <= C.feed.totalItems; pos++) {
      if (C.feed.adPositions.includes(pos) && ai < order.length) {
        const p = Common.patternInfo(order[ai++]);
        seq.push({ kind: "ad", pattern: p.pattern, patternInfo: p, item_id: `p${p.pattern}`,
          account: p.performer === "ugc" ? C.adAccount.ugc : C.adAccount.official.replace("{product}", p.product.toLowerCase().replace(/\s+/g, "_")),
          caption: p.performer === "ugc" ? `最近これにハマってる #${p.flavor}` : `新発売 ${p.product}（${p.flavor}）` });
      } else if (fi < fill.length) {
        const f = fill[fi++];
        seq.push({ kind: "filler", filler: f, item_id: f.id, account: f.account, caption: f.caption });
      }
    }
    return seq;
  }

  async function stepFeed() {
    showAbort(false);
    if (!C.feed.enabled) return stepFeedEach();
    const seq = buildFeed();
    session.feed_order = seq.map((s) => s.item_id);
    const shell = playerShell(); show(shell);
    const t0 = performance.now();
    const limit = C.feed.timeLimitSec * (SHORT ? SHORT / 12 : 1);
    const overTime = () => (performance.now() - t0) / 1000 > limit;
    const adsLeft = (i) => seq.slice(i).some((x) => x.kind === "ad");
    for (let i = 0; i < seq.length; i++) {
      const it = seq[i];
      if (overTime() && it.kind === "filler") { if (!adsLeft(i)) break; else continue; }
      const autoSkip = AUTO ? (Math.random() < 0.5 ? rnd(0.3, SHORT ? 2.5 : 6) : null) : undefined;
      const rec = await playOne(shell, it, { timeUp: it.kind === "filler" ? () => overTime() && adsLeft(i + 1) : null, autoSkip });
      session.feed.push({ feed_position: i + 1, kind: it.kind, item_id: it.item_id, pattern: it.pattern ?? null, ...rec });
      save();
    }
    session.feed_seconds = (performance.now() - t0) / 1000; save();
    stepRateIntro();
  }

  // feed.enabled=false のとき：広告4本を1本ずつ見て、そのつど評価
  async function stepFeedEach() {
    const order = C.latinSquare[session.group];
    for (let k = 0; k < order.length; k++) {
      const p = Common.patternInfo(order[k]);
      const shell = playerShell(); show(shell);
      const rec = await playOne(shell, { kind: "ad", pattern: p.pattern, patternInfo: p, account: C.adAccount.ugc, caption: "" }, { autoSkip: AUTO ? (Math.random() < 0.5 ? rnd(0.3, 2.5) : null) : undefined });
      session.feed.push({ feed_position: k + 1, kind: "ad", item_id: `p${p.pattern}`, pattern: p.pattern, ...rec }); save();
      await rateOne(p, k, order.length);
    }
    stepPost();
  }

  // ---------- 7. 評価 ----------
  function stepRateIntro() {
    showAbort(true);
    const el = h(`<section class="screen"><h1>動画はここまでです</h1><p>おつかれさまでした。次に、途中で流れた動画のいくつかについて質問します。見た覚えがない場合も、画像と名前から感じたままにお答えください。</p><button class="btn" id="next">次へ</button></section>`);
    el.querySelector("#next").addEventListener("click", async () => {
      const order = session.feed.filter((f) => f.kind === "ad").map((f) => f.pattern);
      for (let k = 0; k < order.length; k++) await rateOne(Common.patternInfo(order[k]), k, order.length);
      stepPost();
    });
    show(el);
    if (AUTO) setTimeout(() => el.querySelector("#next").click(), 150);
  }

  function rateOne(p, k, n) {
    return new Promise((resolve) => {
      const t0 = performance.now();
      const ans = {};
      const el = h(`<section class="screen">
        <div class="progress">${k + 1} / ${n}</div>
        <div class="rate-head">${S.thumb(p)}<div><h1 style="margin:0">${esc(p.product)}</h1><div class="note">${esc(p.flavor)}味の飲み物の動画</div></div></div>
        <div id="recall"></div><div id="items"></div>
        <button class="btn" id="next" disabled>次へ</button></section>`);
      const total = C.ratingItems.length + 1;
      const next = el.querySelector("#next");
      const check = () => { next.disabled = Object.keys(ans).length < total; };
      el.querySelector("#recall").appendChild(optGroup({ label: "さきほどの動画の中で、この動画を見た覚えがありますか", options: ["はい", "いいえ", "わからない"] }, null, (v) => { ans.recall = v; check(); }));
      const box = el.querySelector("#items");
      C.ratingItems.forEach((it) => {
        const row = h(`<div class="item"><div class="q">${esc(it.text)}</div></div>`);
        row.appendChild(scale(7, "まったくそう思わない", "とてもそう思う", (v) => { ans[it.key] = v; check(); }));
        box.appendChild(row);
      });
      next.addEventListener("click", () => { ans.rating_time_sec = (performance.now() - t0) / 1000; session.ratings[p.pattern] = ans; save(); resolve(); });
      show(el);
      if (AUTO) {
        el.querySelectorAll("#recall .opt")[Math.floor(Math.random() * 3)].click();
        el.querySelectorAll(".scale7").forEach((g) => g.querySelectorAll(".pt")[Math.floor(Math.random() * 7)].click());
        setTimeout(() => next.click(), 120);
      }
    });
  }

  // ---------- 8. 事後アンケート ----------
  function stepPost() {
    const el = h(`<section class="screen"><h1>最後に、いくつか質問です</h1><div id="qs"></div><button class="btn" id="next" disabled>次へ</button></section>`);
    const qs = el.querySelector("#qs"), next = el.querySelector("#next");
    const ans = { pref: {} };
    const flavors = C.patterns.map((p) => p.flavor);
    const check = () => { next.disabled = !(flavors.every((f) => ans.pref[f]) && ans.habit_skip && ans.noticed); };
    C.post.forEach((q) => {
      if (q.type === "flavor5") {
        const box = h(`<div class="field"><div class="q">${esc(q.label)}</div></div>`);
        flavors.forEach((f) => { const row = h(`<div class="item"><div class="q">${esc(f)}</div></div>`); row.appendChild(scale(5, "嫌い", "好き", (v) => { ans.pref[f] = v; check(); })); box.appendChild(row); });
        qs.appendChild(box);
      } else if (q.type === "text") {
        const box = h(`<div class="field"><label>${esc(q.label)}</label><textarea></textarea></div>`);
        box.querySelector("textarea").addEventListener("input", (e) => (ans[q.key] = e.target.value));
        qs.appendChild(box);
      } else qs.appendChild(optGroup(q, null, (v) => { ans[q.key] = v; check(); }));
    });
    next.addEventListener("click", () => { session.post = ans; save(); stepDebrief(); });
    show(el);
    if (AUTO) {
      el.querySelectorAll(".scale7").forEach((g) => g.querySelectorAll(".pt")[Math.floor(Math.random() * 5)].click());
      el.querySelectorAll(".opts").forEach((b) => { const o = b.querySelectorAll(".opt"); o[Math.floor(Math.random() * o.length)].click(); });
      setTimeout(() => next.click(), 150);
    }
  }

  // ---------- 9. デブリーフィング ----------
  function stepDebrief() {
    const el = h(`<section class="screen">
      <h1>調査の本当の目的について</h1>
      <p>ご協力ありがとうございました。最後に、この調査の目的をご説明します。</p>
      <div class="card">
        <p>この調査は、<b>SNSのショート動画広告の作り方（出演者の見せ方と、冒頭3秒の作り方）によって、広告を飛ばすかどうかや、商品を買いたい気持ちがどう変わるか</b>を調べる研究でした。</p>
        <p>最初に「広告の研究」とお伝えすると、ふだんより我慢して最後まで見てしまうため、目的を広くお伝えしていました。ご了承ください。</p>
        <p>・途中で流れた飲み物（ZEST UP など）は、<b>実在しない架空の商品</b>です。</p>
        <p>・それぞれの動画を<b>何秒見たか、いつ飛ばしたか</b>を記録していました。</p>
      </div>
      <p>この説明をふまえて、記録したデータを研究に使ってよいかを選んでください。「使わないでほしい」を選んだ場合、データはすべて削除します。</p>
      <button class="btn" id="yes">データの利用に同意する</button>
      <button class="btn secondary" id="no">データを使わないでほしい（削除する）</button>
    </section>`);
    el.querySelector("#yes").addEventListener("click", async () => {
      session.consent_final = true; session.status = "complete"; session.finished_at = new Date().toISOString(); save();
      showAbort(false); leaving = true;
      const r = await Common.send(session);
      session.sent = r.ok; save();
      stepEnd(true);
    });
    el.querySelector("#no").addEventListener("click", () => { Common.Store.remove(session.session_id); session = null; showAbort(false); leaving = true; stepEnd(false); });
    show(el);
    if (AUTO) setTimeout(() => el.querySelector("#yes").click(), 150);
  }

  function stepEnd(kept) {
    const el = h(`<section class="screen"><h1>ご協力ありがとうございました</h1>
      <p>${kept ? "回答を記録しました。" : "データは削除しました。"}調査はこれで終わりです。</p>
      <p class="note">この調査の目的は、ほかの参加予定者には話さないようお願いします（結果に影響するため）。</p>
      ${AUTO ? `<h2>自動操縦の結果（縦長CSV）</h2><pre id="csv" style="font-size:11px;white-space:pre;overflow:auto;background:#f4f5f8;padding:10px;border-radius:8px"></pre>` : ""}
    </section>`);
    show(el);
    if (AUTO && kept) {
      const last = Common.Store.all().slice(-1);
      el.querySelector("#csv").textContent = Common.toCSV(Common.longRows(last)).replace(/^\uFEFF/, "");
      document.body.dataset.autoDone = "1";
    }
  }

  // ---------- 開始 ----------
  // スプレッドシートの設定と動画URLを読み込んでから始める
  (async () => {
    if (C.endpoint) show(h(`<section class="screen"><p class="note">読み込み中…</p></section>`));
    const rc = await Common.loadRemoteConfig();
    window.__configSource = rc.source;
    const qp = parseInt(Q.get("pid"), 10);
    if (qp >= 1) start(qp); else stepSetup();
  })();
})();
