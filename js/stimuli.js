/* =========================================================
 * 動画の再生部分
 * - 動画ファイルがあれば <video> で再生
 * - 無ければ「仮動画（絵コンテ）」をHTMLで再生（時間は内部の時計で進む）
 * どちらも同じ操作（play / pause / time / destroy）で扱える
 * ========================================================= */
(function () {
  const C = window.CONFIG;
  const PRICE = "168円";
  const CTA = "詳しくはプロフィールのリンクから";

  function bottle(p, size) {
    const s = size || 1;
    return `<div class="sb-bottle" style="--c:${p.color};--s:${s}"><div class="sb-cap"></div><div class="sb-label">${p.product}<small>${p.flavor}</small></div></div>`;
  }
  function avatar() { return `<div class="sb-avatar"><div class="sb-face">🙂</div><div class="sb-selfie">自撮り</div></div>`; }

  // 広告の絵コンテ（0〜3秒が操作部分、3秒以降は演者スタイルごとに共通）
  function adScenes(p) {
    const hook = {
      "ugc-yes": `<div class="sb-ugc">${avatar()}<div class="sb-big pop">午後の講義で寝落ちする人、<br>正直これ飲んで！</div></div>`,
      "ugc-no": `<div class="sb-ugc">${avatar()}<div class="sb-calm fade">今日新しく発売された<br>${p.product}を紹介します</div></div>`,
      "official-yes": `<div class="sb-official"><div class="sb-kinetic"><span>午後の</span><span>集中力、</span><span>落ちて</span><span>いませんか？</span></div></div>`,
      "official-no": `<div class="sb-official"><div class="sb-logo fade">${p.product}</div>${bottle(p, 1.1)}<div class="sb-calm fade">新発売の${p.product}。</div></div>`,
    }[`${p.performer}-${p.hook}`];
    const common = p.performer === "ugc"
      ? [
          { from: 3, to: 8, html: `<div class="sb-ugc">${avatar()}${bottle(p, 0.8)}<div class="sb-tel fade">飲んでみたらスッキリ。<br>${p.flavor}味で甘すぎない</div></div>` },
          { from: 8, to: 11.5, html: `<div class="sb-ugc">${bottle(p, 1)}<div class="sb-price pop">コンビニで ${PRICE}</div></div>` },
          { from: 11.5, to: 15.01, html: `<div class="sb-ugc">${bottle(p, 0.9)}<div class="sb-cta fade">${CTA}</div></div>` },
        ]
      : [
          { from: 3, to: 6.5, html: `<div class="sb-official">${bottle(p, 1.3)}<div class="sb-logo fade">${p.product}</div></div>` },
          { from: 6.5, to: 11, html: `<div class="sb-official"><div class="sb-diagram">${bottle(p, 0.7)}<ul class="fade"><li>ビタミンC 配合</li><li>カフェイン 40mg</li><li>糖類ゼロ</li></ul></div></div>` },
          { from: 11, to: 13, html: `<div class="sb-official">${bottle(p, 1)}<div class="sb-price pop">${PRICE}</div></div>` },
          { from: 13, to: 15.01, html: `<div class="sb-official">${bottle(p, 0.9)}<div class="sb-cta fade">${CTA}</div></div>` },
        ];
    return [{ from: 0, to: 3, html: hook }, ...common];
  }

  const FILLER = {
    sea:   { bg: "linear-gradient(#7fc8f8,#1d6fa3)", icon: "🌊", lines: ["朝6時の海", "誰もいない", "波の音だけ"] },
    cat:   { bg: "linear-gradient(#f6e7d7,#c9a27e)", icon: "🐈", lines: ["箱を置いたら", "入った", "出てこない"] },
    food:  { bg: "linear-gradient(#ffe0a3,#e98a15)", icon: "🍛", lines: ["今日の学食", "カツカレー", "400円"] },
    study: { bg: "linear-gradient(#e8edf3,#8fa3b8)", icon: "📚", lines: ["25:00", "集中タイム", "一緒にがんばろう"] },
    sky:   { bg: "linear-gradient(#ffb88c,#6a3093)", icon: "🌇", lines: ["17:42", "今日の夕焼け", "グラデーション"] },
    sport: { bg: "linear-gradient(#d4fc79,#5fa36a)", icon: "🤸", lines: ["ストレッチ①", "ストレッチ②", "ストレッチ③"] },
    cafe:  { bg: "linear-gradient(#f3e5d8,#8d6e63)", icon: "☕", lines: ["駅前の新店", "ラテアート", "また来たい"] },
    game:  { bg: "linear-gradient(#232526,#414345)", icon: "🎮", lines: ["このコンボ", "決まると", "気持ちいい"] },
    practice: { bg: "linear-gradient(#a8edea,#fed6e3)", icon: "⛰️", lines: ["練習用の動画です", "上にスワイプして", "次へ進んでください"] },
  };
  function fillerScenes(theme, dur) {
    const f = FILLER[theme] || FILLER.sea;
    const step = dur / f.lines.length;
    return f.lines.map((l, i) => ({ from: i * step, to: (i + 1) * step + (i === f.lines.length - 1 ? 0.01 : 0),
      html: `<div class="sb-filler"><div class="sb-icon float">${f.icon}</div><div class="sb-line fade">${l}</div></div>` }));
  }
  function fillerBg(theme) { return (FILLER[theme] || FILLER.sea).bg; }

  // ---- 仮動画プレイヤー ----
  function SimPlayer(container, opts) {
    const el = document.createElement("div");
    el.className = "sb-stage paused";
    el.style.background = opts.bg || "#111";
    el.innerHTML = `<div class="sb-mark">仮動画（絵コンテ）</div><div class="sb-scene"></div>`;
    container.appendChild(el);
    const sceneEl = el.querySelector(".sb-scene");
    let t = 0, last = null, playing = false, raf = null, idx = -1;
    const dur = opts.durationSec;
    const loop = !!opts.loop;
    const listeners = {};
    function emit(n) { (listeners[n] || []).forEach((f) => f()); }
    function render() {
      const i = opts.scenes.findIndex((s) => t >= s.from && t < s.to);
      if (i !== idx && i >= 0) { idx = i; sceneEl.innerHTML = opts.scenes[i].html; }
    }
    function tick(now) {
      if (!playing) return;
      if (last !== null) t += (now - last) / 1000;
      last = now;
      if (t >= dur) {
        if (loop) { t = t % dur; idx = -1; }
        else { t = dur; render(); playing = false; emit("ended"); return; }
      }
      render();
      raf = requestAnimationFrame(tick);
    }
    render();
    return {
      kind: "sim",
      ready: Promise.resolve(),
      play() { if (playing) return Promise.resolve(); playing = true; last = null; el.classList.remove("paused"); raf = requestAnimationFrame(tick); emit("playing"); return Promise.resolve(); },
      pause() { playing = false; el.classList.add("paused"); cancelAnimationFrame(raf); },
      time() { return Math.min(t, dur); },
      duration: dur,
      on(n, f) { (listeners[n] = listeners[n] || []).push(f); },
      setMuted() {},
      destroy() { playing = false; cancelAnimationFrame(raf); el.remove(); },
      stallCount: () => 0,
    };
  }

  // ---- 動画ファイルのプレイヤー ----
  function VideoPlayer(container, opts) {
    const v = document.createElement("video");
    v.className = "sb-video";
    v.src = opts.file; v.playsInline = true; v.setAttribute("playsinline", ""); v.preload = "auto";
    v.loop = !!opts.loop; v.controls = false; v.muted = false;
    container.appendChild(v);
    let stalls = 0, started = false;
    const listeners = {};
    function emit(n) { (listeners[n] || []).forEach((f) => f()); }
    v.addEventListener("waiting", () => { if (started) stalls++; });
    v.addEventListener("playing", () => { started = true; emit("playing"); });
    v.addEventListener("ended", () => emit("ended"));
    const ready = new Promise((res, rej) => {
      const to = setTimeout(() => rej(new Error("timeout")), 5000);
      v.addEventListener("loadedmetadata", () => { clearTimeout(to); res(); }, { once: true });
      v.addEventListener("error", () => { clearTimeout(to); rej(new Error("error")); }, { once: true });
    });
    return {
      kind: "video",
      ready,
      play() { return v.play(); },
      pause() { v.pause(); },
      time() { return v.currentTime; },
      get duration() { return isFinite(v.duration) ? v.duration : opts.durationSec; },
      on(n, f) { (listeners[n] = listeners[n] || []).push(f); },
      setMuted(m) { v.muted = m; },
      destroy() { v.pause(); v.removeAttribute("src"); v.load(); v.remove(); },
      stallCount: () => stalls,
    };
  }

  function useFiles() {
    const q = new URLSearchParams(location.search);
    if (q.get("real") === "1") return true;
    if (q.get("real") === "0" || q.get("test") === "1") return false;
    return C.useVideoFiles && location.protocol !== "file:";
  }

  // item: { kind:"ad"|"filler"|"practice", pattern?, filler? }
  async function create(container, item, opts) {
    opts = opts || {};
    let spec;
    if (item.kind === "ad") {
      const p = item.patternInfo;
      spec = { file: p.file, durationSec: C.adDurationSec, scenes: adScenes(p), bg: p.performer === "ugc" ? "linear-gradient(#fdfbfb,#ebedee)" : "linear-gradient(#fff,#f1f3f6)" };
    } else if (item.kind === "filler") {
      const f = item.filler;
      spec = { file: f.file, durationSec: f.durationSec, scenes: fillerScenes(f.theme, f.durationSec), bg: fillerBg(f.theme) };
    } else {
      spec = { file: C.practice.file, durationSec: C.practice.durationSec, scenes: fillerScenes("practice", C.practice.durationSec), bg: fillerBg("practice") };
    }
    spec.loop = !!opts.loop;
    if (opts.testShort) { const k = opts.testShort / spec.durationSec; spec.scenes = spec.scenes.map((s) => ({ ...s, from: s.from * k, to: s.to * k })); spec.durationSec = opts.testShort; }
    if (useFiles() && spec.file && !opts.testShort) {
      const vp = VideoPlayer(container, spec);
      try { await vp.ready; return vp; } catch (e) { vp.destroy(); }
    }
    return SimPlayer(container, spec);
  }

  // 評価画面用のサムネイル（動画の1.5秒時点の場面を静止表示）
  function thumb(p) {
    const s = adScenes(p).find((x) => 1.5 >= x.from && 1.5 < x.to);
    const bg = p.performer === "ugc" ? "linear-gradient(#fdfbfb,#ebedee)" : "linear-gradient(#fff,#f1f3f6)";
    if (p.thumb) return `<div class="thumb"><img src="${p.thumb}" alt="${p.product}の動画の場面"></div>`;
    return `<div class="thumb"><div class="sb-stage paused" style="background:${bg}"><div class="sb-scene">${s.html}</div></div></div>`;
  }

  window.Stimuli = { create, thumb, useFiles };
})();
