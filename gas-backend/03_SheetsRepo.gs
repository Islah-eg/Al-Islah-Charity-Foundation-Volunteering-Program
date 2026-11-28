/**
 * 03_SheetsRepo.gs
 * طبقة التعامل مع Google Sheets ومطابقة العناوين (Header Mapping)
 */

function getPrimarySpreadsheet_() {
  return SpreadsheetApp.openById(CONFIG.PRIMARY_SPREADSHEET_ID);
}

function getExternalSpreadsheet_() {
  return SpreadsheetApp.openById(CONFIG.EXTERNAL_SPREADSHEET_ID);
}

/**
 * البحث عن اسم العمود الحقيقي في مصفوفة العناوين عبر المطابقة التامة ثم المطابقة الموحّدة
 */
function findMatchingHeader_(headers, targetName) {
  for (var i = 0; i < headers.length; i++) {
    if (String(headers[i]).trim() === String(targetName).trim()) {
      return headers[i];
    }
  }
  var normTarget = normalizeArabic_(targetName);
  for (var j = 0; j < headers.length; j++) {
    if (normalizeArabic_(headers[j]) === normTarget) {
      return headers[j];
    }
  }
  return null;
}

/**
 * الحصول على قيمة حقل من كائن صف باستخدام اسم عنوان مرن
 */
function getField_(rowObj, headers, fieldName) {
  if (rowObj.hasOwnProperty(fieldName)) return rowObj[fieldName];
  var matched = findMatchingHeader_(headers, fieldName);
  if (matched && rowObj.hasOwnProperty(matched)) {
    return rowObj[matched];
  }
  return '';
}

/**
 * تعيين قيمة حقل في كائن صف باستخدام اسم عنوان مرن
 */
function setField_(rowObj, headers, fieldName, value) {
  var matched = findMatchingHeader_(headers, fieldName);
  if (matched) {
    rowObj[matched] = value;
    return true;
  }
  return false;
}

/**
 * قراءة ورقة عمل كاملة إلى كائنات منظمة مع الحفاظ على أرقام الصفوف الفعلية
 */
function readSheetData_(spreadsheet, sheetName) {
  var sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) {
    throw new Error('الصفحة غير موجودة: ' + sheetName);
  }
  var tz = spreadsheet.getSpreadsheetTimeZone() || 'Africa/Cairo';
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 1 || lastCol < 1) {
    return { sheet: sheet, headers: [], rows: [], timeZone: tz };
  }

  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0].map(function (h) { return String(h).trim(); });
  var rows = [];

  for (var r = 1; r < values.length; r++) {
    var rawRow = values[r];
    var isEmpty = rawRow.every(function (cell) {
      return cell === '' || cell === null || cell === undefined;
    });
    if (isEmpty) continue;

    var obj = {};
    for (var c = 0; c < headers.length; c++) {
      var header = headers[c];
      if (!header) continue;
      obj[header] = formatCellForRead_(header, rawRow[c], tz);
    }
    rows.push({
      rowIndex: r + 1, // 1-based sheet row
      data: obj
    });
  }

  return { sheet: sheet, headers: headers, rows: rows, timeZone: tz };
}

/**
 * إضافة صف جديد إلى ورقة عمل بمطابقة العناوين (Header Mapping) وضبط تنسيق الوقت والتاريخ
 */
function findGovernorateHeader_(headers) {
  var aliases = CONFIG.GOVERNORATE_HEADERS || ['المحافظة', 'المحافظة التي ترغب للتطوع بها'];
  for (var i = 0; i < aliases.length; i++) {
    var m = findMatchingHeader_(headers, aliases[i]);
    if (m) return m;
  }
  return null;
}

function appendMappedRow_(targetSheet, targetHeaders, sourceObj, sourceHeaders) {
  var rowValues = [];
  var timeCols = [];
  var dateCols = [];

  for (var c = 0; c < targetHeaders.length; c++) {
    var targetHeader = targetHeaders[c];
    var val = '';
    if (sourceObj.hasOwnProperty(targetHeader)) {
      val = sourceObj[targetHeader];
    } else if (sourceHeaders) {
      val = getField_(sourceObj, sourceHeaders, targetHeader);
    } else {
      var found = findMatchingHeader_(Object.keys(sourceObj), targetHeader);
      if (found) val = sourceObj[found];
    }

    if (
      (val === '' || val === null || val === undefined) &&
      (normalizeArabic_(targetHeader) === normalizeArabic_('المحافظة') ||
        normalizeArabic_(targetHeader) === normalizeArabic_('المحافظة التي ترغب للتطوع بها'))
    ) {
      val = getGovernorateValue_(sourceObj, sourceHeaders);
    }

    var prepared = prepareCellForWrite_(targetHeader, val);
    rowValues.push(prepared);

    var norm = normalizeArabic_(targetHeader);
    if (norm === normalizeArabic_('الوقت من') || norm === normalizeArabic_('الوقت الى')) {
      timeCols.push(c + 1);
    } else if (
      norm === normalizeArabic_('تاريخ التواصل الاول') ||
      norm === normalizeArabic_('تاريخ التواصل الثانى') ||
      norm === normalizeArabic_('تاريخ التواصل الثاني')
    ) {
      dateCols.push(c + 1);
    }
  }

  var newRowIdx = targetSheet.getLastRow() + 1;
  var range = targetSheet.getRange(newRowIdx, 1, 1, targetHeaders.length);

  // فرض تنسيق النص الصريح على أعمدة الوقت والتاريخ قبل الكتابة لمنع تحويل 1899
  for (var t = 0; t < timeCols.length; t++) {
    targetSheet.getRange(newRowIdx, timeCols[t]).setNumberFormat('@');
  }
  for (var d = 0; d < dateCols.length; d++) {
    targetSheet.getRange(newRowIdx, dateCols[d]).setNumberFormat('@');
  }

  range.setValues([rowValues]);
  return newRowIdx;
}

/**
 * تحديث حقول محددة في صف موجود مع حماية تنسيق الوقت والتاريخ
 */
function updateRowFields_(sheet, headers, rowIndex, updatesObj) {
  var keys = Object.keys(updatesObj);
  for (var i = 0; i < keys.length; i++) {
    var fieldName = keys[i];
    var matchedHeader = findMatchingHeader_(headers, fieldName);
    if (!matchedHeader && normalizeArabic_(fieldName) === normalizeArabic_('المحافظة')) {
      matchedHeader = findGovernorateHeader_(headers);
    }
    if (!matchedHeader) continue;
    var colIdx = headers.indexOf(matchedHeader) + 1;
    if (colIdx < 1) continue;

    var cell = sheet.getRange(rowIndex, colIdx);
    var norm = normalizeArabic_(matchedHeader);
    var prepared = prepareCellForWrite_(matchedHeader, updatesObj[fieldName]);

    if (
      norm === normalizeArabic_('الوقت من') ||
      norm === normalizeArabic_('الوقت الى') ||
      norm === normalizeArabic_('تاريخ التواصل الاول') ||
      norm === normalizeArabic_('تاريخ التواصل الثانى') ||
      norm === normalizeArabic_('تاريخ التواصل الثاني')
    ) {
      cell.setNumberFormat('@');
    }
    cell.setValue(prepared);
  }
}

/**
 * حذف صفوف متعددة بترتيب عكسي للحفاظ على سلامة أرقام الصفوف
 */
function deleteRowsDescending_(sheet, rowIndices) {
  var sorted = rowIndices.slice().sort(function (a, b) { return b - a; });
  for (var i = 0; i < sorted.length; i++) {
    if (sorted[i] >= 2) {
      sheet.deleteRow(sorted[i]);
    }
  }
}

/**
 * التحقق من وجود ورقة المستخدمين والصلاحيات وإنشاؤها تلقائياً عند الحاجة
 */
function ensurePermissionsSheet_() {
  var ss = getPrimarySpreadsheet_();
  var sheet = ss.getSheetByName(CONFIG.SHEETS.PERMISSIONS);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.SHEETS.PERMISSIONS);
    sheet.getRange(1, 1, 1, CONFIG.PERMISSION_HEADERS.length).setValues([CONFIG.PERMISSION_HEADERS]);
    sheet.getRange(1, 1, 1, CONFIG.PERMISSION_HEADERS.length)
      .setBackground('#064e3b')
      .setFontColor('#ffffff')
      .setFontWeight('bold');
    sheet.setFrozenRows(1);

    // إضافة حساب المالك الافتراضي
    var ownerRow = [
      CONFIG.DEFAULT_OWNER.name,
      CONFIG.DEFAULT_OWNER.username,
      CONFIG.DEFAULT_OWNER.password,
      CONFIG.DEFAULT_OWNER.role,
      'الكل',
      true,
      true,
      true,
      true,
      true,
      true,
      true,
      true,
      'نشط'
    ];
    sheet.appendRow(ownerRow);
  } else if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, CONFIG.PERMISSION_HEADERS.length).setValues([CONFIG.PERMISSION_HEADERS]);
  }
  return sheet;
}
