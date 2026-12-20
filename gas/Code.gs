/**
 * =========================================================
 * SNSショート動画広告 視聴実験 ― Googleスプレッドシート連携（Apps Script）
 *
 * このスプレッドシートに、次のものをすべて保存します。
 *   settings     実験の設定（タイトル・連絡先・上限時間など）
 *   videos       実験動画・通常投稿・練習動画のURL
 *   researchers  研究者のユーザー名とパスワード（パスワードはハッシュ化して保存。元の文字は残らない）
 *   sessions     参加者ごとの概要（1人＝1行）
 *   long         実験結果（広告1本＝1行）
 *   feed         フィードの全ログ（投稿1本＝1行）
 *   raw          セッションの全データ（JSON）
 *   login_log    研究者のログイン記録
 *
 * 使い方
 *   1. このスプレッドシートで「拡張機能」→「Apps Script」を開き、このファイルを貼り付けて保存
 *   2. スプレッドシートを開き直すと、メニューに「実験システム」が出る
 *      → 「初期設定（シートを作る）」を実行（初回は権限の許可が必要）
 *      → 「研究者を追加」でユーザー名とパスワードを登録
 *   3. 「デプロイ」→「新しいデプロイ」→ 種類「ウェブアプリ」
 *      実行ユーザー：自分 ／ アクセスできるユーザー：全員
 *   4. 発行されたURL（…/exec）を js/config.js の endpoint に貼る
 *   5. videos シートの url 列に動画のURLを貼る（空欄なら仮動画）
 * =========================================================
 */
const SHEET_ID = "1b2S1prDuZQZ5K9BrZKTkctPkiVPRPCQDe7pDb5M0CU4";
const HASH_ROUNDS = 2000;          // ハッシュの繰り返し回数
const TOKEN_HOURS = 6;             // ログインの有効時間
const MAX_FAILS = 5;               // この回数ログインに失敗すると10分間ロック

function ss_() {
  try { return SpreadsheetApp.openById(SHEET_ID); } catch (e) { return SpreadsheetApp.getActiveSpreadsheet(); }
}
function sheet_(name, header) {
  const ss = ss_();
  let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); if (header) { sh.appendRow(header); sh.setFrozenRows(1); sh.getRange(1, 1, 1, header.length).setFontWeight("bold"); } }
  return sh;
}
function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }

// ---------------- メニュー ----------------
function onOpen() {
  SpreadsheetApp.getUi().createMenu("実験システム")
    .addItem("初期設定（シートを作る）", "setup")
    .addItem("研究者を追加", "addResearcher")
    .addItem("研究者のパスワードを変更", "changePassword")
    .addItem("研究者を削除", "removeResearcher")
    .addToUi();
}

function setup() {
  const st = sheet_("settings", ["key", "value", "説明"]);
  if (st.getLastRow() < 2) {
    st.getRange(2, 1, 6, 3).setValues([
      ["studyTitle", "ショート動画の閲覧体験に関する調査", "説明画面のタイトル（「広告」という語は使わない）"],
      ["researcher", "小嵐 蒼生（2024m032）", "実施者名"],
      ["contact", "", "参加者向けの連絡先メールアドレス"],
      ["estimatedMinutes", "8", "所要時間の目安（分）"],
      ["timeLimitSec", "150", "フィードの上限時間（秒）。4本目の広告を見終えるまでは終わらない"],
      ["adLabel", "広告", "広告にだけ表示するラベル"],
    ]);
  }
  const vd = sheet_("videos", ["id", "種類", "内容", "url", "thumb", "メモ"]);
  if (vd.getLastRow() < 2) {
    vd.getRange(2, 1, 13, 6).setValues([
      ["p1", "広告", "① UGC風×フックあり（ZEST UP・シトラス）", "", "", ""],
      ["p2", "広告", "② UGC風×フックなし（BERRY POP・ベリー）", "", "", ""],
      ["p3", "広告", "③ 企業公式風×フックあり（MINT CLEAR・ミント）", "", "", ""],
      ["p4", "広告", "④ 企業公式風×フックなし（GINGER KICK・ジンジャー）", "", "", ""],
      ["f1", "通常", "海", "", "", ""], ["f2", "通常", "猫", "", "", ""], ["f3", "通常", "学食", "", "", ""], ["f4", "通常", "勉強", "", "", ""],
      ["f5", "通常", "夕焼け", "", "", ""], ["f6", "通常", "ストレッチ", "", "", ""], ["f7", "通常", "カフェ", "", "", ""], ["f8", "通常", "ゲーム", "", "", ""],
      ["practice", "練習", "操作練習用", "", "", ""],
    ]);
  }
  sheet_("researchers", ["username", "salt", "password_hash", "created_at", "last_login", "メモ"]);
  sheet_("sessions", ["received_at", "session_id", "pid", "group", "status", "test_mode", "started_at", "finished_at", "ads_skipped", "feed_seconds"]);
  sheet_("long"); sheet_("feed");
  sheet_("raw", ["received_at", "session_id", "pid", "json"]);
  sheet_("login_log", ["time", "username", "result"]);
  const def = ss_().getSheetByName("シート1") || ss_().getSheetByName("Sheet1");
  if (def && def.getLastRow() === 0 && ss_().getSheets().length > 1) ss_().deleteSheet(def);
  SpreadsheetApp.getUi().alert("初期設定が終わりました。次に「研究者を追加」でログイン用のユーザー名とパスワードを登録してください。");
}

// ---------------- パスワード ----------------
function hash_(salt, password) {
  let d = salt + ":" + password;
  for (let i = 0; i < HASH_ROUNDS; i++) {
    const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, d, Utilities.Charset.UTF_8);
    d = bytes.map(function (b) { return ("0" + (b & 0xff).toString(16)).slice(-2); }).join("");
  }
  return d;
}
function findResearcher_(username) {
  const sh = sheet_("researchers", ["username", "salt", "password_hash", "created_at", "last_login", "メモ"]);
  const v = sh.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) if (String(v[i][0]) === username) return { row: i + 1, salt: v[i][1], hash: v[i][2] };
  return null;
}
function askNew_(title) {
  const ui = SpreadsheetApp.getUi();
  const u = ui.prompt(title, "ユーザー名（半角英数字）", ui.ButtonSet.OK_CANCEL);
  if (u.getSelectedButton() !== ui.Button.OK) return null;
  const username = u.getResponseText().trim();
  if (!/^[A-Za-z0-9_.-]{3,32}$/.test(username)) { ui.alert("ユーザー名は半角英数字3〜32文字にしてください。"); return null; }
  const p = ui.prompt(title, "パスワード（8文字以上）\n※シートには元に戻せない形（ハッシュ）だけが保存されます", ui.ButtonSet.OK_CANCEL);
  if (p.getSelectedButton() !== ui.Button.OK) return null;
  const password = p.getResponseText();
  if (password.length < 8) { ui.alert("パスワードは8文字以上にしてください。"); return null; }
  return { username: username, password: password };
}
function addResearcher() {
  const a = askNew_("研究者を追加"); if (!a) return;
  if (findResearcher_(a.username)) { SpreadsheetApp.getUi().alert("そのユーザー名はすでにあります。"); return; }
  const salt = Utilities.getUuid();
  sheet_("researchers").appendRow([a.username, salt, hash_(salt, a.password), new Date(), "", ""]);
  SpreadsheetApp.getUi().alert(a.username + " を追加しました。");
}
function changePassword() {
  const a = askNew_("パスワードを変更"); if (!a) return;
  const r = findResearcher_(a.username); if (!r) { SpreadsheetApp.getUi().alert("そのユーザー名はありません。"); return; }
  const salt = Utilities.getUuid();
  sheet_("researchers").getRange(r.row, 2, 1, 2).setValues([[salt, hash_(salt, a.password)]]);
  SpreadsheetApp.getUi().alert("パスワードを変更しました。");
}
function removeResearcher() {
  const ui = SpreadsheetApp.getUi();
  const u = ui.prompt("研究者を削除", "削除するユーザー名", ui.ButtonSet.OK_CANCEL);
  if (u.getSelectedButton() !== ui.Button.OK) return;
  const r = findResearcher_(u.getResponseText().trim());
  if (!r) { ui.alert("そのユーザー名はありません。"); return; }
  sheet_("researchers").deleteRow(r.row); ui.alert("削除しました。");
}

function login_(username, password) {
  const cache = CacheService.getScriptCache();
  const failKey = "fail_" + username;
  const fails = Number(cache.get(failKey) || 0);
  const log = sheet_("login_log", ["time", "username", "result"]);
  if (fails >= MAX_FAILS) { log.appendRow([new Date(), username, "locked"]); return { ok: false, error: "失敗が続いたため10分間ロックしています" }; }
  const r = findResearcher_(username);
  if (!r || hash_(r.salt, password) !== r.hash) {
    cache.put(failKey, String(fails + 1), 600);
    log.appendRow([new Date(), username, "failed"]);
    return { ok: false, error: "ユーザー名またはパスワードが違います" };
  }
  cache.remove(failKey);
  const token = Utilities.getUuid();
  cache.put("tok_" + token, username, TOKEN_HOURS * 3600);
  sheet_("researchers").getRange(r.row, 5).setValue(new Date());
  log.appendRow([new Date(), username, "ok"]);
  return { ok: true, token: token, username: username, expires_in: TOKEN_HOURS * 3600 };
}
function userOf_(token) { return token ? CacheService.getScriptCache().get("tok_" + token) : null; }

// ---------------- 受け取り ----------------
function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) || "";
    if (action === "config") return json_(publicConfig_());
    if (action === "ping") return json_({ ok: true, message: "つながっています", sheet: ss_().getName() });
    return ContentService.createTextOutput("OK: SNS ad experiment endpoint");
  } catch (err) {
    return json_({ ok: false, error: "Apps Script のエラー：" + String(err) });
  }
}

// 参加者の画面が読む設定（パスワードなどは含めない）
function publicConfig_() {
  const settings = {};
  const st = ss_().getSheetByName("settings");
  if (st) st.getDataRange().getValues().slice(1).forEach(function (r) { if (r[0]) settings[r[0]] = r[1]; });
  const videos = {};
  const vd = ss_().getSheetByName("videos");
  if (vd) vd.getDataRange().getValues().slice(1).forEach(function (r) { if (r[0]) videos[r[0]] = { url: String(r[3] || ""), thumb: String(r[4] || "") }; });
  return { ok: true, settings: settings, videos: videos, fetched_at: new Date().toISOString() };
}

function doPost(e) {
  try { return doPost_(e); }
  catch (err) { return json_({ ok: false, error: "Apps Script のエラー：" + String(err) }); }
}
function doPost_(e) {
  let data;
  try { data = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: "bad json" }); }
  const action = data.action || (data.session ? "submit" : "");
  if (action === "login") return json_(login_(String(data.username || ""), String(data.password || "")));
  if (action === "logout") { if (data.token) CacheService.getScriptCache().remove("tok_" + data.token); return json_({ ok: true }); }
  if (action === "data") {
    const user = userOf_(data.token);
    if (!user) return json_({ ok: false, error: "auth", message: "ログインが必要です" });
    return json_({ ok: true, user: user, sessions: allSessions_() });
  }
  if (action === "submit") return json_(submit_(data));
  return json_({ ok: false, error: "unknown action" });
}

function submit_(data) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const s = data.session || {};
    // 同じ session_id がすでにあれば二重登録しない
    const raw = sheet_("raw", ["received_at", "session_id", "pid", "json"]);
    const ids = raw.getLastRow() > 1 ? raw.getRange(2, 2, raw.getLastRow() - 1, 1).getValues().map(function (r) { return r[0]; }) : [];
    if (ids.indexOf(s.session_id) >= 0) return { ok: true, duplicate: true };
    appendRows_("long", data.long || []);
    appendRows_("feed", data.feed || []);
    const ads = (s.feed || []).filter(function (f) { return f.kind === "ad"; });
    sheet_("sessions").appendRow([new Date(), s.session_id, s.pid, s.group, s.status, s.test_mode ? 1 : 0, s.started_at, s.finished_at,
      ads.filter(function (a) { return a.skipped; }).length, s.feed_seconds]);
    raw.appendRow([new Date(), s.session_id, s.pid, JSON.stringify(s)]);
    return { ok: true };
  } finally { lock.releaseLock(); }
}

function appendRows_(name, rows) {
  if (!rows.length) return;
  const sh = sheet_(name);
  let head;
  if (sh.getLastRow() === 0) { head = Object.keys(rows[0]); sh.appendRow(head); sh.setFrozenRows(1); }
  else head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  const extra = Object.keys(rows[0]).filter(function (k) { return head.indexOf(k) < 0; });
  if (extra.length) { sh.getRange(1, head.length + 1, 1, extra.length).setValues([extra]); head = head.concat(extra); }
  const values = rows.map(function (r) { return head.map(function (h) { return r[h] === undefined || r[h] === null ? "" : r[h]; }); });
  sh.getRange(sh.getLastRow() + 1, 1, values.length, head.length).setValues(values);
}

function allSessions_() {
  const raw = ss_().getSheetByName("raw");
  if (!raw || raw.getLastRow() < 2) return [];
  return raw.getRange(2, 4, raw.getLastRow() - 1, 1).getValues().map(function (r) { try { return JSON.parse(r[0]); } catch (e) { return null; } }).filter(Boolean);
}
