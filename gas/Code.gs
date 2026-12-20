/**
 * Googleスプレッドシートに回答を保存する Apps Script（任意）
 *
 * 使い方
 * 1. 新しいスプレッドシートを作り、「拡張機能」→「Apps Script」を開く
 * 2. このファイルの中身を貼り付けて保存
 * 3. 「デプロイ」→「新しいデプロイ」→ 種類「ウェブアプリ」
 *    実行ユーザー：自分 ／ アクセスできるユーザー：全員
 * 4. 発行されたURL（…/exec）を js/config.js の endpoint に貼る
 *
 * シートは自動で3つ作られます：long（1試行=1行）、feed（フィードの1投稿=1行）、raw（セッションのJSON）
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var data = JSON.parse(e.postData.contents);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    appendRows_(ss, "long", data.long || []);
    appendRows_(ss, "feed", data.feed || []);
    var raw = ss.getSheetByName("raw") || ss.insertSheet("raw");
    if (raw.getLastRow() === 0) raw.appendRow(["received_at", "session_id", "pid", "json"]);
    raw.appendRow([new Date(), data.session.session_id, data.session.pid, JSON.stringify(data.session)]);
    return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) })).setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

function appendRows_(ss, name, rows) {
  if (!rows.length) return;
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  var head;
  if (sh.getLastRow() === 0) {
    head = Object.keys(rows[0]);
    sh.appendRow(head);
  } else {
    head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  }
  var values = rows.map(function (r) { return head.map(function (h) { return r[h] === undefined ? "" : r[h]; }); });
  sh.getRange(sh.getLastRow() + 1, 1, values.length, head.length).setValues(values);
}

function doGet() {
  return ContentService.createTextOutput("OK: SNS ad experiment endpoint");
}
