/* =========================================================
 * 実験設定（研究者が編集するファイル）
 * - key（列名になる値）は変更しないでください
 * - 文言・動画ファイル名・提示順はここで変えられます
 * ========================================================= */
window.CONFIG = {
  // ---- データ保存 ----
  storageKey: "snsad_v3_sessions",
  // Googleスプレッドシートに送る場合は gas/Code.gs のWebアプリURLを入れる（空なら端末内保存のみ）
  endpoint: "https://script.google.com/macros/s/AKfycbypccZ9mZ_-VCYCthRKX6CgRHpPHwa-rqYpWCtFxFbMY6PKDnB5zHTfbisriXIsKUitoQ/exec",

  // ---- 説明画面（カバーストーリー）----
  // 「広告」「プロモーション」という語は使わない（要求特性の対策）
  studyTitle: "ショート動画の閲覧体験に関する調査",
  researcher: "小嵐 蒼生（2024m032）",
  contact: "（連絡先メールアドレスを記入）",
  estimatedMinutes: 8,

  // ---- 実験動画（2×2）----
  // performer: ugc / official   hook: yes / no
  patterns: [
    { pattern: 1, performer: "ugc",      hook: "yes", product: "ZEST UP",     flavor: "シトラス",   color: "#F2B705", file: "videos/p1.mp4", thumb: "" },
    { pattern: 2, performer: "ugc",      hook: "no",  product: "BERRY POP",   flavor: "ベリー",     color: "#C2185B", file: "videos/p2.mp4", thumb: "" },
    { pattern: 3, performer: "official", hook: "yes", product: "MINT CLEAR",  flavor: "ミント",     color: "#00A88F", file: "videos/p3.mp4", thumb: "" },
    { pattern: 4, performer: "official", hook: "no",  product: "GINGER KICK", flavor: "ジンジャー", color: "#D9822B", file: "videos/p4.mp4", thumb: "" },
  ],
  adDurationSec: 15,

  // Williams型の釣り合い型ラテン方格（G1〜G4）。group = ((ID − 1) % 4) + 1
  latinSquare: {
    1: [1, 2, 3, 4],
    2: [2, 4, 1, 3],
    3: [3, 1, 4, 2],
    4: [4, 3, 2, 1],
  },

  // ---- フィード ----
  feed: {
    enabled: true,
    adPositions: [3, 6, 9, 12],   // フィードの何本目に広告を置くか（1始まり）
    totalItems: 12,
    timeLimitSec: 150,            // 上限時間。ただし4本目の広告を見終えるまでは終了しない
    adLabel: "広告",              // 広告にだけ表示するラベル（実際のSNSと同じ）
  },

  // 通常の投稿（フィラー）。file が無ければ仮動画を表示
  fillers: [
    { id: "f1", account: "tabi_no_kiroku",  caption: "朝の海、静かすぎた #旅",          theme: "sea",    durationSec: 12, file: "videos/f1.mp4" },
    { id: "f2", account: "neko_daily",      caption: "うちの猫が箱から出てこない",       theme: "cat",    durationSec: 10, file: "videos/f2.mp4" },
    { id: "f3", account: "gakusyoku_log",   caption: "今日の学食、当たりの日",           theme: "food",   durationSec: 12, file: "videos/f3.mp4" },
    { id: "f4", account: "study_with_me",   caption: "25分集中タイマー回します",         theme: "study",  durationSec: 14, file: "videos/f4.mp4" },
    { id: "f5", account: "sora_photo",      caption: "夕焼けのグラデーション",           theme: "sky",    durationSec: 11, file: "videos/f5.mp4" },
    { id: "f6", account: "kinniku_gakusei", caption: "自宅でできるストレッチ3つ",        theme: "sport",  durationSec: 13, file: "videos/f6.mp4" },
    { id: "f7", account: "cafe_meguri",     caption: "駅前に新しいカフェできてた",       theme: "cafe",   durationSec: 12, file: "videos/f7.mp4" },
    { id: "f8", account: "game_clip_jp",    caption: "このコンボ決まると気持ちいい",     theme: "game",   durationSec: 10, file: "videos/f8.mp4" },
  ],
  practice: { file: "videos/practice.mp4", durationSec: 8 },

  // 広告のアカウント表示（SNS風）
  adAccount: {
    ugc: "haruka_daigakusei",
    official: "{product}_official",
  },

  // 実際の動画ファイルを使うか（false なら常に仮動画）。URL に ?real=1 / ?real=0 でも切り替え可
  useVideoFiles: true,

  // ---- 事前アンケート ----
  pre: [
    { key: "gender", type: "single", label: "性別", options: ["男性", "女性", "その他", "回答しない"] },
    { key: "grade", type: "single", label: "学年", options: ["1年", "2年", "3年", "4年", "その他"] },
    { key: "sns", type: "multi", label: "よく使うSNS（いくつでも）", options: ["TikTok", "Instagram", "YouTube", "X", "LINE VOOM", "その他"] },
    { key: "short_video_time", type: "single", label: "ショート動画を1日にどれくらい見ますか", options: ["30分未満", "30分〜1時間", "1〜2時間", "2〜3時間", "3時間以上"] },
  ],

  // ---- 動画ごとの評価（フィード終了後にまとめて）----
  // 7段階。従属変数 → 操作チェック の順で提示（操作チェックが回答を誘導しないように）
  // ※ 尺度の出典を確定させ、文言を出典どおりに差し替えること
  scale7: ["まったく\nそう思わない", "", "", "どちらとも\nいえない", "", "", "とても\nそう思う"],
  ratingItems: [
    { key: "av1", group: "av", text: "この動画は押しつけがましいと感じた" },
    { key: "av2", group: "av", text: "この動画は見ている流れの邪魔だと感じた" },
    { key: "av3", group: "av", text: "この動画をすぐに飛ばしたいと思った" },
    { key: "av4", group: "av", text: "この動画をうっとうしいと感じた" },
    { key: "im_friendly", group: "im", text: "この動画は親しみやすい" },
    { key: "im_refined",  group: "im", text: "この動画は洗練されている" },
    { key: "im_fluency",  group: "im", text: "この動画の内容はすんなり頭に入った" },
    { key: "im_clear",    group: "im", text: "この動画は何を伝えたいかがわかりやすい" },
    { key: "pi1", group: "pi", text: "この商品を試してみたい" },
    { key: "pi2", group: "pi", text: "この商品を買ってみたい" },
    { key: "pi3", group: "pi", text: "お店で見かけたら手に取ってみたい" },
    { key: "mc_ugc",  group: "mc", text: "一般の人が投稿した動画のように見えた" },
    { key: "mc_hook", group: "mc", text: "動画の最初の数秒で引きつけられた" },
  ],

  // ---- 事後アンケート ----
  post: [
    { key: "pref", type: "flavor5", label: "次の味の飲み物はどれくらい好きですか（1：嫌い 〜 5：好き）" },
    { key: "habit_skip", type: "single", label: "ふだんSNSで広告が流れてきたとき、どうしますか", options: ["ほぼ毎回すぐ飛ばす", "よく飛ばす", "半分くらい見る", "だいたい見る", "ほとんど最後まで見る"] },
    { key: "noticed", type: "single", label: "見ている途中で、この調査は広告について調べているのではと思いましたか", options: ["まったく思わなかった", "少し思った", "はっきりそう思った"] },
    { key: "comment", type: "text", label: "気づいたこと・感想があれば（任意）" },
  ],
};
