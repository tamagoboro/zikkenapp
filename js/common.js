/* 保存・CSV・送信の共通処理 */
(function () {
  const C = window.CONFIG;

  const Store = {
    all() {
      try { return JSON.parse(localStorage.getItem(C.storageKey) || "[]"); } catch (e) { return []; }
    },
    saveAll(arr) {
      try { localStorage.setItem(C.storageKey, JSON.stringify(arr)); return true; } catch (e) { return false; }
    },
    upsert(session) {
      const arr = Store.all();
      const i = arr.findIndex((s) => s.session_id === session.session_id);
      if (i >= 0) arr[i] = session; else arr.push(session);
      return Store.saveAll(arr);
    },
    remove(sessionId) {
      Store.saveAll(Store.all().filter((s) => s.session_id !== sessionId));
    },
    available() {
      try { const k = "__t"; localStorage.setItem(k, "1"); localStorage.removeItem(k); return true; } catch (e) { return false; }
    },
  };

  function mean(a) { const v = a.filter((x) => x !== null && x !== undefined && !isNaN(x)); return v.length ? v.reduce((p, c) => p + c, 0) / v.length : null; }
  function r3(x) { return x === null || x === undefined || isNaN(x) ? "" : Math.round(x * 1000) / 1000; }
  function patternInfo(p) { return C.patterns.find((x) => x.pattern === p); }

  // 1試行（広告1本）= 1行
  function longRows(sessions) {
    const rows = [];
    sessions.forEach((s) => {
      const fillers = (s.feed || []).filter((f) => f.kind === "filler" && !f.time_up);
      const baseRatio = mean(fillers.map((f) => f.watch_ratio));
      const baseSkip = mean(fillers.map((f) => (f.skipped ? 1 : 0)));
      const seen = (s.feed || []).filter((f) => f.kind === "ad").map((f) => f.pattern);
      const order = seen.length === 4 ? seen : (s.order_override || C.latinSquare[s.group] || []);
      order.forEach((p, idx) => {
        const info = patternInfo(p);
        const t = (s.feed || []).find((f) => f.kind === "ad" && f.pattern === p) || {};
        const r = (s.ratings || {})[p] || {};
        const avs = ["av1", "av2", "av3", "av4"].map((k) => r[k]);
        const pis = ["pi1", "pi2", "pi3"].map((k) => r[k]);
        const ims = ["im_friendly", "im_refined", "im_fluency", "im_clear"].map((k) => r[k]);
        rows.push({
          session_id: s.session_id, pid: s.pid, group: s.group, status: s.status, test_mode: s.test_mode ? 1 : 0, simulated: s.simulated ? 1 : 0,
          position: idx + 1, pattern: p, performer: info.performer, hook: info.hook, product: info.product, flavor: info.flavor,
          feed_position: t.feed_position ?? "", skipped: t.skipped ? 1 : 0, completed: t.completed ? 1 : 0,
          early_exit_3s: t.skipped && t.watch_time_sec < 3 ? 1 : 0,
          watch_time_sec: r3(t.watch_time_sec), watch_ratio: r3(t.watch_ratio), wall_time_sec: r3(t.wall_time_sec),
          gesture_start_sec: r3(t.gesture_start_sec), stall_count: t.stall_count ?? "", hidden_count: t.hidden_count ?? "",
          recall: r.recall ?? "",
          av1: r.av1 ?? "", av2: r.av2 ?? "", av3: r.av3 ?? "", av4: r.av4 ?? "", av_mean: r3(mean(avs)),
          im_friendly: r.im_friendly ?? "", im_refined: r.im_refined ?? "", im_fluency: r.im_fluency ?? "", im_clear: r.im_clear ?? "", im_mean: r3(mean(ims)),
          pi1: r.pi1 ?? "", pi2: r.pi2 ?? "", pi3: r.pi3 ?? "", pi_mean: r3(mean(pis)),
          mc_ugc: r.mc_ugc ?? "", mc_hook: r.mc_hook ?? "",
          rating_time_sec: r3(r.rating_time_sec), rating_mode: s.rating_mode || "after_feed",
          flavor_pref: (s.post && s.post.pref && s.post.pref[info.flavor]) ?? "",
          baseline_watch_ratio: r3(baseRatio), baseline_skip_rate: r3(baseSkip),
          feed_items_seen: (s.feed || []).length, feed_seconds: r3(s.feed_seconds), practice_watch_sec: r3(s.practice_watch_sec),
          gender: s.pre?.gender ?? "", grade: s.pre?.grade ?? "", sns: (s.pre?.sns || []).join("|"), short_video_time: s.pre?.short_video_time ?? "",
          habit_skip: s.post?.habit_skip ?? "", noticed: s.post?.noticed ?? "",
          stimulus: t.stimulus || "", started_at: s.started_at || "", finished_at: s.finished_at || "",
        });
      });
    });
    return rows;
  }

  // 1人 = 1行（パターン番号ごとに列）
  function wideRows(sessions) {
    const longs = longRows(sessions);
    const keys = ["skipped", "early_exit_3s", "watch_time_sec", "watch_ratio", "recall", "av_mean", "im_mean", "pi_mean", "mc_ugc", "mc_hook", "position", "flavor_pref"];
    return sessions.map((s) => {
      const row = { session_id: s.session_id, pid: s.pid, group: s.group, status: s.status, test_mode: s.test_mode ? 1 : 0, simulated: s.simulated ? 1 : 0,
        gender: s.pre?.gender ?? "", grade: s.pre?.grade ?? "", short_video_time: s.pre?.short_video_time ?? "", habit_skip: s.post?.habit_skip ?? "", noticed: s.post?.noticed ?? "" };
      const mine = longs.filter((r) => r.session_id === s.session_id);
      if (mine[0]) { row.baseline_watch_ratio = mine[0].baseline_watch_ratio; row.baseline_skip_rate = mine[0].baseline_skip_rate; }
      [1, 2, 3, 4].forEach((p) => {
        const r = mine.find((x) => x.pattern === p) || {};
        keys.forEach((k) => (row[`p${p}_${k}`] = r[k] ?? ""));
      });
      return row;
    });
  }

  // フィードの1投稿 = 1行
  function feedRows(sessions) {
    const rows = [];
    sessions.forEach((s) => (s.feed || []).forEach((f) => rows.push({
      session_id: s.session_id, pid: s.pid, group: s.group, status: s.status, test_mode: s.test_mode ? 1 : 0, simulated: s.simulated ? 1 : 0,
      feed_position: f.feed_position, kind: f.kind, item_id: f.item_id, pattern: f.pattern ?? "", duration_sec: f.duration_sec,
      watch_time_sec: r3(f.watch_time_sec), watch_ratio: r3(f.watch_ratio), wall_time_sec: r3(f.wall_time_sec), gesture_start_sec: r3(f.gesture_start_sec),
      skipped: f.skipped ? 1 : 0, completed: f.completed ? 1 : 0, time_up: f.time_up ? 1 : 0, stall_count: f.stall_count ?? "", hidden_count: f.hidden_count ?? "", stimulus: f.stimulus || "",
    })));
    return rows;
  }

  function toCSV(rows) {
    if (!rows.length) return "\uFEFF";
    const head = Object.keys(rows[0]);
    const esc = (v) => { const s = v === null || v === undefined ? "" : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return "\uFEFF" + [head.join(","), ...rows.map((r) => head.map((h) => esc(r[h])).join(","))].join("\n");
  }

  function parseCSV(text) {
    text = text.replace(/^\uFEFF/, "");
    const rows = []; let row = []; let cur = ""; let q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === ",") { row.push(cur); cur = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; }
      else cur += ch;
    }
    if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
    const head = rows.shift() || [];
    return rows.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
  }

  function download(name, content, mime) {
    const blob = new Blob([content], { type: mime || "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  function stamp() { const d = new Date(); const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}`; }

  // ---------- スプレッドシート（Apps Script）との通信 ----------
  async function api(body, timeoutMs) {
    if (!C.endpoint) return { ok: false, error: "no_endpoint" };
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), timeoutMs || 20000);
    try {
      const res = await fetch(C.endpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body), signal: ctl.signal });
      const text = await res.text();
      try { return JSON.parse(text); }
      catch (e) { return { ok: false, error: "Apps Script から想定外の応答がありました。デプロイの「アクセスできるユーザー」が「全員」になっているか確認してください。", detail: text.slice(0, 200) }; }
    } catch (e) {
      return { ok: false, error: "スプレッドシート（Apps Script）につながりません。①デプロイの「アクセスできるユーザー」が「全員」か ②Code.gs を直したあと「新バージョン」でデプロイし直したか を確認してください。", detail: String(e) };
    }
    finally { clearTimeout(to); }
  }

  // 実験結果を送信。失敗しても端末内には残る（管理画面から再送できる）
  async function send(session) {
    if (!C.endpoint) return { ok: false, reason: "no_endpoint" };
    const body = { action: "submit", session, long: longRows([session]), feed: feedRows([session]) };
    const r = await api(body);
    if (r.ok) return { ok: true };
    // 応答が読めない環境向けの予備（送信だけ行う）
    try { await fetch(C.endpoint, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) }); return { ok: true, unconfirmed: true }; }
    catch (e) { return { ok: false, reason: String(e) }; }
  }

  // Googleドライブの共有リンクを、動画として読み込めるURLに直す
  function videoUrl(u) {
    if (!u) return "";
    const m = String(u).match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]+)/);
    return m ? `https://drive.google.com/uc?export=download&id=${m[1]}` : String(u).trim();
  }

  // スプレッドシートの settings / videos を CONFIG に反映（前回分は端末に保存して、通信できないときに使う）
  function applyRemote(rc) {
    if (!rc || !rc.ok) return false;
    const s = rc.settings || {}, v = rc.videos || {};
    ["studyTitle", "researcher", "contact"].forEach((k) => { if (s[k]) C[k] = String(s[k]); });
    if (s.estimatedMinutes) C.estimatedMinutes = Number(s.estimatedMinutes) || C.estimatedMinutes;
    if (s.timeLimitSec) C.feed.timeLimitSec = Number(s.timeLimitSec) || C.feed.timeLimitSec;
    if (s.adLabel) C.feed.adLabel = String(s.adLabel);
    C.patterns.forEach((p) => { const r = v["p" + p.pattern]; if (r) { if (r.url) p.file = videoUrl(r.url); if (r.thumb) p.thumb = videoUrl(r.thumb); } });
    C.fillers.forEach((f) => { const r = v[f.id]; if (r && r.url) f.file = videoUrl(r.url); });
    if (v.practice && v.practice.url) C.practice.file = videoUrl(v.practice.url);
    C._remote = rc.fetched_at || true;
    return true;
  }
  async function loadRemoteConfig() {
    if (!C.endpoint) return { source: "file" };
    const key = C.storageKey + "_remote_config";
    try {
      const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 6000);
      const res = await fetch(C.endpoint + (C.endpoint.includes("?") ? "&" : "?") + "action=config", { signal: ctl.signal });
      clearTimeout(to);
      const rc = await res.json();
      if (applyRemote(rc)) { try { localStorage.setItem(key, JSON.stringify(rc)); } catch (e) {} return { source: "sheet" }; }
    } catch (e) {}
    try { if (applyRemote(JSON.parse(localStorage.getItem(key) || "null"))) return { source: "cache" }; } catch (e) {}
    return { source: "file" };
  }

  // ---------- 研究者ログイン（管理画面・分析ページ） ----------
  const TOKEN_KEY = "snsad_token";
  const Auth = {
    token() { try { const t = JSON.parse(sessionStorage.getItem(TOKEN_KEY) || "null"); return t && t.exp > Date.now() ? t : null; } catch (e) { return null; } },
    async login(username, password) {
      const r = await api({ action: "login", username, password });
      if (r.ok) sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ token: r.token, user: r.username, exp: Date.now() + (r.expires_in - 60) * 1000 }));
      return r;
    },
    logout() { const t = Auth.token(); if (t) api({ action: "logout", token: t.token }); sessionStorage.removeItem(TOKEN_KEY); },
    async fetchSessions() {
      const t = Auth.token(); if (!t) return { ok: false, error: "auth" };
      const r = await api({ action: "data", token: t.token }, 60000);
      if (!r.ok && r.error === "auth") sessionStorage.removeItem(TOKEN_KEY);
      return r;
    },
    // ページ全体をログイン画面で隠す。endpoint 未設定なら端末内モードで通す
    gate(onReady) {
      if (!C.endpoint) {
        const b = document.createElement("div"); b.className = "warn noprint";
        b.textContent = "送信先（config.js の endpoint）が未設定のため、ログインなしの端末内モードで動いています。スプレッドシートと連携すると、研究者ログインが必要になります。";
        document.querySelector(".wide").prepend(b); onReady(null); return;
      }
      const t = Auth.token();
      if (t) { onReady(t); return; }
      const wrap = document.querySelector(".wide"); wrap.style.display = "none";
      const box = document.createElement("div");
      box.className = "screen";
      box.innerHTML = `<h1>研究者ログイン</h1><p class="note">スプレッドシートに登録したユーザー名とパスワードを入力してください。</p>
        <div class="field"><label for="lu">ユーザー名</label><input id="lu" type="text" autocomplete="username"></div>
        <div class="field"><label for="lp">パスワード</label><input id="lp" type="password" autocomplete="current-password"></div>
        <div id="lerr" class="warn hidden"></div><button class="btn" id="lgo">ログイン</button>`;
      document.body.prepend(box);
      const go = async () => {
        const btn = box.querySelector("#lgo"); btn.disabled = true; btn.textContent = "確認中…";
        const r = await Auth.login(box.querySelector("#lu").value.trim(), box.querySelector("#lp").value);
        btn.disabled = false; btn.textContent = "ログイン";
        if (r.ok) { box.remove(); wrap.style.display = ""; onReady(Auth.token()); }
        else { const e = box.querySelector("#lerr"); e.textContent = (r.error || "ログインできませんでした") + (r.detail ? `（詳細：${r.detail}）` : ""); e.classList.remove("hidden"); }
      };
      box.querySelector("#lgo").addEventListener("click", go);
      box.querySelector("#lp").addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
    },
  };

  window.Common = { Store, longRows, wideRows, feedRows, toCSV, parseCSV, download, stamp, send, api, mean, patternInfo, videoUrl, loadRemoteConfig, Auth };
})();
