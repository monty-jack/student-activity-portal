/**
 * Database.gs — Ultra-fast single-RPC Google Sheets access (getDataRange),
 * per-execution memory cache, dashboard cache invalidation, and LockService safety.
 * Paste into: Database.gs
 */

var _SS_INSTANCE_ = null;
var _SHEET_DATA_CACHE_ = {};

function getCachedSpreadsheet_() {
  if (!_SS_INSTANCE_) {
    _SS_INSTANCE_ = SpreadsheetApp.openById(getSpreadsheetId_());
  }
  return _SS_INSTANCE_;
}

function invalidateSheetCache_(sheetName) {
  if (sheetName) delete _SHEET_DATA_CACHE_[sheetName];
  else _SHEET_DATA_CACHE_ = {};
  try {
    var c = CacheService.getScriptCache();
    c.removeAll(['dash_ADMIN', 'dash_VIEWER']);
  } catch (e) {}
}

function setupDatabase() {
  var ss = getCachedSpreadsheet_();
  var created = [];
  var verified = [];

  Object.keys(SHEET_SCHEMAS).forEach(function (sheetName) {
    var headers = SHEET_SCHEMAS[sheetName];
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
      created.push(sheetName);
    } else {
      var lastCol = Math.max(sheet.getLastColumn(), headers.length);
      var existing = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
      if (existing.every(function (c) { return String(c).trim() === ''; })) {
        sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
        sheet.setFrozenRows(1);
      }
      verified.push(sheetName);
    }
  });

  invalidateSheetCache_();
  if (readAllRecords_('Settings').length === 0) {
    appendRecordsBatch_('Settings', [
      { key: 'viewerCanSeeStudentNames', value: 'true', updatedAt: nowIso_() },
      { key: 'viewerCanSeeWhatsapp', value: 'false', updatedAt: nowIso_() },
      { key: 'allowManualQrFallback', value: 'true', updatedAt: nowIso_() }
    ]);
  }
  return { message: 'Database setup complete.', createdSheets: created, verifiedSheets: verified };
}

function withScriptLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) throw new Error('Server is busy. Please try again.');
  try { return fn(); } finally { lock.releaseLock(); }
}

/**
 * Reads headers + all rows in ONE single getDataRange() RPC call (2x faster than separate reads).
 */
function readAllRecords_(sheetName, skipCache) {
  if (!skipCache && _SHEET_DATA_CACHE_[sheetName]) {
    return _SHEET_DATA_CACHE_[sheetName];
  }
  var ss = getCachedSpreadsheet_();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) throw new Error('Sheet "' + sheetName + '" missing. Run setupDatabase() first.');

  var all = sheet.getDataRange().getValues();
  if (all.length < 2) {
    _SHEET_DATA_CACHE_[sheetName] = [];
    return [];
  }

  var headers = all[0].map(function (h) { return String(h).trim(); });
  var records = [];
  for (var i = 1; i < all.length; i++) {
    var row = all[i];
    var obj = { _rowIndex: i + 1 };
    var hasAny = false;
    for (var c = 0; c < headers.length; c++) {
      var key = headers[c];
      if (!key) continue;
      var val = row[c];
      if (val !== '' && val !== null && val !== undefined) hasAny = true;
      obj[key] = val;
    }
    if (hasAny) records.push(obj);
  }
  _SHEET_DATA_CACHE_[sheetName] = records;
  return records;
}

function getHeadersForWrite_(sheetName) {
  var ss = getCachedSpreadsheet_();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) throw new Error('Sheet "' + sheetName + '" missing.');
  var headers = SHEET_SCHEMAS[sheetName];
  return { sheet: sheet, headers: headers };
}

function appendRecord_(sheetName, recordObj) {
  var info = getHeadersForWrite_(sheetName);
  var row = info.headers.map(function (h) {
    return sanitizeCell_(recordObj[h] !== undefined ? recordObj[h] : '');
  });
  info.sheet.appendRow(row);
  invalidateSheetCache_(sheetName);
  return recordObj;
}

function appendRecordsBatch_(sheetName, recordList) {
  if (!recordList || recordList.length === 0) return;
  var info = getHeadersForWrite_(sheetName);
  var rows = recordList.map(function (rec) {
    return info.headers.map(function (h) {
      return sanitizeCell_(rec[h] !== undefined ? rec[h] : '');
    });
  });
  var startRow = info.sheet.getLastRow() + 1;
  info.sheet.getRange(startRow, 1, rows.length, info.headers.length).setValues(rows);
  invalidateSheetCache_(sheetName);
}

function updateRecordById_(sheetName, idField, idValue, updates) {
  var ss = getCachedSpreadsheet_();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) return false;
  var all = sheet.getDataRange().getValues();
  if (all.length < 2) return false;

  var headers = all[0].map(function (h) { return String(h).trim(); });
  var idColIdx = headers.indexOf(idField);
  if (idColIdx === -1) throw new Error('ID column not found: ' + idField);

  for (var i = 1; i < all.length; i++) {
    if (String(all[i][idColIdx]) === String(idValue)) {
      var updatedRow = headers.map(function (h, idx) {
        return updates.hasOwnProperty(h) ? sanitizeCell_(updates[h]) : all[i][idx];
      });
      sheet.getRange(i + 1, 1, 1, headers.length).setValues([updatedRow]);
      invalidateSheetCache_(sheetName);
      return true;
    }
  }
  return false;
}

function getSettingsMap_() {
  var rows = readAllRecords_('Settings');
  var map = {};
  rows.forEach(function (r) { map[String(r.key)] = String(r.value); });
  return map;
}
