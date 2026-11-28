/**
 * 제일린쌤 · Office Korean, K-Drama Style — Google Sheets 무료 DB
 * =============================================================
 * 쓰는 법 (약 1분)
 *   1. 새 Google 스프레드시트를 연다.
 *   2. 확장 프로그램 → Apps Script 를 누르고, 이 파일 내용을 전부 붙여넣고 저장(💾).
 *   3. 배포 → 새 배포 → 유형: 웹 앱
 *        실행 계정: 나
 *        액세스: 모든 사용자
 *      → 배포 → 나온 웹 앱 URL(…/exec) 복사.
 *   4. 앱의 선생님 모드(PIN 1234) → 시트 연결 탭에 그 URL을 붙여넣고 Save & Sync.
 *
 * 그러면 이 스프레드시트에 Cards / Submissions 두 탭이 자동으로 생기고,
 * 단어·제출물·피드백이 여기에 쌓입니다. 비용은 0원입니다(구글 계정과 시트만 사용).
 *
 * 앱이 부르는 주소 (모두 GET — Apps Script는 POST 리다이렉트에서 본문이 사라져서 GET만 씁니다)
 *   ?action=ping                                  연결 확인
 *   ?action=init                                  카드·제출물 전체 읽기
 *   ?action=saveCard&card={JSON}                  카드 추가/수정 (id 기준 upsert)
 *   ?action=deleteCard&id=…                       카드 삭제
 *   ?action=saveSubmission&submission={JSON}      쓰기 숙제 저장/수정
 *   ?action=saveFeedback&id=…&feedback=…&feedbackAt=…   선생님 피드백 저장
 *   ?action=deleteSubmission&id=…                 제출물 삭제
 *   &callback=함수명 을 붙이면 JSONP로도 응답합니다(fetch가 막힌 브라우저용).
 */

var VERSION = '1.0';
var CARDS_SHEET = 'Cards';
var SUBS_SHEET = 'Submissions';

var CARD_HEADERS = [
  'id', 'ko', 'rom', 'meaning', 'example', 'exampleEn',
  'tip', 'prompt', 'cat', 'catLabel', 'assign', 'audioUrl', 'updatedAt'
];

var SUB_HEADERS = [
  'id', 'student', 'cardId', 'exprKo', 'text',
  'createdAt', 'feedback', 'feedbackAt', 'status', 'updatedAt'
];

/* ---------------------------------------------------------------- entry points */

function doGet(e) {
  return handleRequest(e);
}

function doPost(e) {
  return handleRequest(e);
}

/** 처음 한 번 손으로 실행해도 두 탭이 만들어지도록 둔 함수입니다. */
function setup() {
  getOrCreateSheet(CARDS_SHEET, CARD_HEADERS);
  getOrCreateSheet(SUBS_SHEET, SUB_HEADERS);
  return 'Cards / Submissions 준비 완료';
}

/* ---------------------------------------------------------------- request handling */

function handleRequest(e) {
  var params = {};
  var source = (e && e.parameter) || {};
  for (var key in source) {
    if (Object.prototype.hasOwnProperty.call(source, key)) params[key] = source[key];
  }
  try {
    if (e && e.postData && e.postData.contents) {
      var body = JSON.parse(e.postData.contents);
      for (var bodyKey in body) {
        if (Object.prototype.hasOwnProperty.call(body, bodyKey)) params[bodyKey] = body[bodyKey];
      }
    }
  } catch (err) {
    // form 인코딩 POST 등 JSON 본문이 아니면 무시합니다.
  }

  var callback = String(params.callback || '');
  var action = String(params.action || 'init').toLowerCase();
  var result;
  try {
    result = runAction(action, params);
  } catch (err) {
    result = { ok: false, error: String((err && err.message) ? err.message : err) };
  }
  return respond(result, callback);
}

function respond(payload, callback) {
  var json = JSON.stringify(payload);
  if (callback) {
    return ContentService
      .createTextOutput(callback + '(' + json + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService
    .createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}

function runAction(action, params) {
  switch (action) {
    case 'ping':
      return ping();
    case 'init':
      return sheetInit();
    case 'savecard':
      return saveCard(params);
    case 'deletecard':
      return deleteById(CARDS_SHEET, CARD_HEADERS, params.id);
    case 'savesubmission':
      return saveSubmission(params);
    case 'savefeedback':
      return saveFeedback(params);
    case 'deletesubmission':
      return deleteById(SUBS_SHEET, SUB_HEADERS, params.id);
    case 'setup':
      return { ok: true, message: setup() };
    default:
      throw new Error('unknown action: ' + action);
  }
}

/* ---------------------------------------------------------------- actions */

function ping() {
  return {
    ok: true,
    version: VERSION,
    spreadsheet: getSpreadsheet().getName(),
    cards: readRows(CARDS_SHEET, CARD_HEADERS).length,
    submissions: readRows(SUBS_SHEET, SUB_HEADERS).length,
    time: new Date().toISOString()
  };
}

function sheetInit() {
  return {
    ok: true,
    version: VERSION,
    cards: readRows(CARDS_SHEET, CARD_HEADERS),
    submissions: readRows(SUBS_SHEET, SUB_HEADERS)
  };
}

function saveCard(params) {
  var card = params.card ? JSON.parse(params.card) : params;
  if (!card || !String(card.id || '').trim()) {
    throw new Error('card.id is required');
  }
  return withLock(function () {
    var row = upsertRow(CARDS_SHEET, CARD_HEADERS, card);
    return { ok: true, row: row, card: card };
  });
}

function saveSubmission(params) {
  var sub = params.submission ? JSON.parse(params.submission) : params;
  if (!sub || !String(sub.id || '').trim()) {
    throw new Error('submission.id is required');
  }
  if (sub.student === undefined && sub.name !== undefined) sub.student = sub.name;
  if (sub.cardId === undefined && sub.exprId !== undefined) sub.cardId = sub.exprId;
  if (!sub.status) {
    sub.status = String(sub.feedback || '').trim() ? 'done' : 'waiting';
  }
  return withLock(function () {
    var row = upsertRow(SUBS_SHEET, SUB_HEADERS, sub);
    return { ok: true, row: row };
  });
}

function saveFeedback(params) {
  var id = String(params.id || '').trim();
  if (!id) throw new Error('id is required');
  var feedback = String(params.feedback || '');
  return withLock(function () {
    var sheet = getOrCreateSheet(SUBS_SHEET, SUB_HEADERS);
    var cols = ensureHeaders(sheet, SUB_HEADERS);
    var row = idIndex(sheet, cols)[id];
    if (!row) return { ok: false, error: 'submission not found: ' + id };

    var stamp = Number(params.feedbackAt);
    if (!isFinite(stamp) || stamp <= 0) stamp = new Date().getTime();
    writeCells(sheet, cols, row, {
      feedback: feedback,
      feedbackAt: stamp,
      status: feedback.trim() ? 'done' : 'waiting',
      updatedAt: new Date().toISOString()
    });
    return { ok: true, row: row, id: id };
  });
}

function deleteById(sheetName, headers, id) {
  var key = String(id || '').trim();
  if (!key) throw new Error('id is required');
  return withLock(function () {
    var sheet = getOrCreateSheet(sheetName, headers);
    var cols = ensureHeaders(sheet, headers);
    var row = idIndex(sheet, cols)[key];
    if (!row) return { ok: true, deleted: false, id: key };
    sheet.deleteRow(row);
    return { ok: true, deleted: true, id: key };
  });
}

/* ---------------------------------------------------------------- sheet helpers */

function getSpreadsheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error('스프레드시트에 연결된 스크립트가 아닙니다. 시트에서 확장 프로그램 → Apps Script 로 열어 주세요.');
  }
  return ss;
}

function getOrCreateSheet(name, headers) {
  var ss = getSpreadsheet();
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  ensureHeaders(sheet, headers || []);
  return sheet;
}

/**
 * 1행의 머리글을 읽어 실제 열 순서를 돌려주고, 빠진 항목은 오른쪽에 덧붙입니다.
 * 열 순서가 바뀌거나 나중에 항목이 늘어도 데이터가 어긋나지 않게 하기 위해서입니다.
 */
function ensureHeaders(sheet, headers) {
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var row = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var cols = [];
  for (var i = 0; i < row.length; i++) {
    var name = String(row[i] === null || row[i] === undefined ? '' : row[i]).trim();
    if (name && cols.indexOf(name) === -1) cols.push(name);
  }

  var changed = cols.length === 0;
  for (var j = 0; j < headers.length; j++) {
    if (cols.indexOf(headers[j]) === -1) {
      cols.push(headers[j]);
      changed = true;
    }
  }

  if (changed) {
    var headerRange = sheet.getRange(1, 1, 1, cols.length);
    headerRange.setValues([cols]);
    headerRange.setFontWeight('bold');
    headerRange.setBackground('#F6EFE6');
    headerRange.setFontColor('#2D221E');
    sheet.setFrozenRows(1);
  }
  return cols;
}

function idIndex(sheet, cols) {
  var index = {};
  var idCol = cols.indexOf('id') + 1;
  if (idCol < 1) return index;
  var last = sheet.getLastRow();
  if (last < 2) return index;
  var values = sheet.getRange(2, idCol, last - 1, 1).getValues();
  for (var i = 0; i < values.length; i++) {
    var id = String(values[i][0] === null || values[i][0] === undefined ? '' : values[i][0]).trim();
    if (id) index[id] = i + 2;
  }
  return index;
}

function readRows(sheetName, headers) {
  var sheet = getOrCreateSheet(sheetName, headers);
  var cols = ensureHeaders(sheet, headers);
  var last = sheet.getLastRow();
  var out = [];
  if (last < 2) return out;

  var values = sheet.getRange(2, 1, last - 1, cols.length).getValues();
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var obj = {};
    var hasValue = false;
    for (var j = 0; j < cols.length; j++) {
      var value = row[j];
      if (value instanceof Date) value = value.getTime();
      if (value !== '' && value !== null && value !== undefined) hasValue = true;
      obj[cols[j]] = (value === null || value === undefined) ? '' : value;
    }
    if (hasValue && String(obj.id || '').trim()) out.push(obj);
  }
  return out;
}

function upsertRow(sheetName, headers, obj) {
  var sheet = getOrCreateSheet(sheetName, headers);
  var cols = ensureHeaders(sheet, headers);
  var id = String(obj.id).trim();
  var row = idIndex(sheet, cols)[id];

  if (!row) {
    row = Math.max(sheet.getLastRow() + 1, 2);
    var idCol = cols.indexOf('id') + 1;
    if (idCol > 0) sheet.getRange(row, idCol).setValue(id);
  }

  var patch = {};
  for (var i = 0; i < headers.length; i++) {
    var key = headers[i];
    if (key === 'id') continue;
    if (obj[key] !== undefined && obj[key] !== null) patch[key] = obj[key];
  }
  patch.updatedAt = new Date().toISOString();
  writeCells(sheet, cols, row, patch);
  return row;
}

// 한 행에서 바뀐 칸만 씁니다(시트 전체를 다시 쓰지 않아 빠르고, 다른 열은 건드리지 않습니다).
function writeCells(sheet, cols, row, patch) {
  for (var key in patch) {
    if (!Object.prototype.hasOwnProperty.call(patch, key)) continue;
    var col = cols.indexOf(key) + 1;
    if (col < 1) continue;
    var value = patch[key];
    if (value instanceof Date) value = value.getTime();
    sheet.getRange(row, col).setValue(value === null || value === undefined ? '' : value);
  }
}

function withLock(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    SpreadsheetApp.flush();
    return fn();
  } finally {
    lock.releaseLock();
  }
}
