/**
 * 05_TransferService.gs
 * محرك النقل الفردي (onEdit) والنقل الجماعي المزدوج والترحيل النهائي وتوليد الأكواد
 */

function hasDecisionConfirmation_(val) {
  if (val === true) return true;
  if (val === false || val === null || val === undefined) return false;
  return String(val).trim() !== '';
}

function isValidStatus_(status) {
  var norm = normalizeArabic_(status);
  for (var i = 0; i < CONFIG.VALID_STATUSES.length; i++) {
    if (normalizeArabic_(CONFIG.VALID_STATUSES[i]) === norm) {
      return CONFIG.VALID_STATUSES[i];
    }
  }
  return '';
}

/**
 * النقل الفردي اللحظي (مطابق لدالة onEdit)
 */
function singleTransferRow_(sourceSheetName, rowIndex) {
  var ss = getPrimarySpreadsheet_();
  var sourceData = readSheetData_(ss, sourceSheetName);
  var targetRowObj = null;

  for (var i = 0; i < sourceData.rows.length; i++) {
    if (sourceData.rows[i].rowIndex === Number(rowIndex)) {
      targetRowObj = sourceData.rows[i];
      break;
    }
  }
  if (!targetRowObj) {
    throw new Error('الصف المطلوب غير موجود أو تم نقله بالفعل.');
  }

  var row = targetRowObj.data;
  var status = isValidStatus_(getField_(row, sourceData.headers, 'الحالة'));
  var reason = String(getField_(row, sourceData.headers, 'السبب') || '').trim();

  if (!status || !reason) {
    setField_(row, sourceData.headers, 'تم', false);
    updateRowFields_(sourceData.sheet, sourceData.headers, targetRowObj.rowIndex, { 'تم': false });
    throw new Error('يجب تحديد الحالة (قبول / رفض / تأجيل) وكتابة السبب قبل النقل.');
  }

  if (normalizeArabic_(status) === normalizeArabic_(sourceSheetName)) {
    updateRowFields_(sourceData.sheet, sourceData.headers, targetRowObj.rowIndex, { 'تم': false });
    throw new Error('المتطوع موجود بالفعل في صفحة "' + status + '".');
  }

  var targetData = readSheetData_(ss, status);
  var rowToCopy = JSON.parse(JSON.stringify(row));
  setField_(rowToCopy, sourceData.headers, 'تم', false);

  appendMappedRow_(targetData.sheet, targetData.headers, rowToCopy, sourceData.headers);
  sourceData.sheet.deleteRow(targetRowObj.rowIndex);

  return {
    ok: true,
    movedCount: 1,
    from: sourceSheetName,
    to: status,
    volunteerName: getField_(row, sourceData.headers, 'الاسم')
  };
}

/**
 * مشغّل Google Sheets التلقائي عند تعديل عمود "تم" مباشرة داخل الشيت
 */
function onEdit(e) {
  if (!e || !e.range) return;
  var sheet = e.range.getSheet();
  var sheetName = sheet.getName();
  var allowed = [
    CONFIG.SHEETS.FORM,
    CONFIG.SHEETS.ACCEPTED,
    CONFIG.SHEETS.REJECTED,
    CONFIG.SHEETS.POSTPONED
  ];
  if (allowed.indexOf(sheetName) === -1) return;
  if (e.range.getRow() < 2) return;

  var lastCol = sheet.getLastColumn();
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h).trim();
  });
  var editedHeader = headers[e.range.getColumn() - 1];
  if (normalizeArabic_(editedHeader) !== normalizeArabic_('تم')) return;
  if (!toBool_(e.value)) return;

  try {
    var result = singleTransferRow_(sheetName, e.range.getRow());
    SpreadsheetApp.getActiveSpreadsheet().toast(
      'تم نقل "' + result.volunteerName + '" إلى صفحة ' + result.to,
      'نقل فوري ناجح',
      4
    );
  } catch (err) {
    SpreadsheetApp.getActiveSpreadsheet().toast(err.message, 'تعذر النقل', 5);
  }
}

/**
 * النقل الجماعي من استمارة تطوع (مطابق لدالة batchTransferVolunteers)
 * الشروط الأربعة: الحالة محددة + السبب مكتوب + تأكيد المقابلة مفعل + تأكيد القرار به بيانات
 */
function batchTransferVolunteers_() {
  var ss = getPrimarySpreadsheet_();
  var sourceData = readSheetData_(ss, CONFIG.SHEETS.FORM);

  var targetCache = {};
  CONFIG.VALID_STATUSES.forEach(function (st) {
    targetCache[st] = readSheetData_(ss, st);
  });

  var rowsToDelete = [];
  var summary = { 'قبول': 0, 'رفض': 0, 'تأجيل': 0 };
  var skipped = 0;

  for (var i = 0; i < sourceData.rows.length; i++) {
    var entry = sourceData.rows[i];
    var row = entry.data;
    var status = isValidStatus_(getField_(row, sourceData.headers, 'الحالة'));
    var reason = String(getField_(row, sourceData.headers, 'السبب') || '').trim();
    var interviewConfirmed = toBool_(getField_(row, sourceData.headers, 'تأكيد المقابلة'));
    var decisionConfirmed = hasDecisionConfirmation_(getField_(row, sourceData.headers, 'تأكيد القرار'));

    if (!status || !reason || !interviewConfirmed || !decisionConfirmed) {
      skipped++;
      continue;
    }

    var rowToCopy = JSON.parse(JSON.stringify(row));
    setField_(rowToCopy, sourceData.headers, 'تم', false);

    var target = targetCache[status];
    appendMappedRow_(target.sheet, target.headers, rowToCopy, sourceData.headers);
    rowsToDelete.push(entry.rowIndex);
    summary[status]++;
  }

  deleteRowsDescending_(sourceData.sheet, rowsToDelete);

  return {
    ok: true,
    totalMoved: rowsToDelete.length,
    skipped: skipped,
    breakdown: summary
  };
}

/**
 * النقل الجماعي بين صفحات قبول / رفض / تأجيل (مطابق لدالة batchTransferStatusSheets)
 */
function batchTransferStatusSheets_() {
  var ss = getPrimarySpreadsheet_();
  var statusSheets = [CONFIG.SHEETS.ACCEPTED, CONFIG.SHEETS.REJECTED, CONFIG.SHEETS.POSTPONED];
  var cache = {};
  statusSheets.forEach(function (name) {
    cache[name] = readSheetData_(ss, name);
  });

  var totalMoved = 0;
  var movements = [];

  statusSheets.forEach(function (currentSheetName) {
    var sourceData = cache[currentSheetName];
    var rowsToDelete = [];

    for (var i = 0; i < sourceData.rows.length; i++) {
      var entry = sourceData.rows[i];
      var row = entry.data;
      var newStatus = isValidStatus_(getField_(row, sourceData.headers, 'الحالة'));
      var reason = String(getField_(row, sourceData.headers, 'السبب') || '').trim();
      var interviewConfirmed = toBool_(getField_(row, sourceData.headers, 'تأكيد المقابلة'));
      var decisionConfirmed = hasDecisionConfirmation_(getField_(row, sourceData.headers, 'تأكيد القرار'));

      if (!newStatus || normalizeArabic_(newStatus) === normalizeArabic_(currentSheetName)) {
        continue;
      }
      if (!reason || !interviewConfirmed || !decisionConfirmed) {
        continue;
      }

      var rowToCopy = JSON.parse(JSON.stringify(row));
      setField_(rowToCopy, sourceData.headers, 'تم', false);

      var target = cache[newStatus];
      appendMappedRow_(target.sheet, target.headers, rowToCopy, sourceData.headers);
      rowsToDelete.push(entry.rowIndex);
      totalMoved++;
      movements.push({
        name: getField_(row, sourceData.headers, 'الاسم'),
        from: currentSheetName,
        to: newStatus
      });
    }

    deleteRowsDescending_(sourceData.sheet, rowsToDelete);
  });

  return {
    ok: true,
    totalMoved: totalMoved,
    movements: movements
  };
}

/**
 * حساب أعلى رقم تسلسلي فعلي لكود المحافظة عبر جميع صفحات شيت إدارة التطوع الخارجي
 */
function buildMaxCodeSequenceMap_(externalSS) {
  var seqMap = {};
  var sheets = externalSS.getSheets();

  for (var s = 0; s < sheets.length; s++) {
    var sheet = sheets[s];
    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    if (lastRow < 2 || lastCol < 1) continue;

    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
      return String(h).trim();
    });
    var codeHeader = findMatchingHeader_(headers, 'الكود');
    if (!codeHeader) continue;

    var codeColIdx = headers.indexOf(codeHeader) + 1;
    var codes = sheet.getRange(2, codeColIdx, lastRow - 1, 1).getValues();
    for (var r = 0; r < codes.length; r++) {
      var val = String(codes[r][0] || '').trim();
      var match = val.match(/^(\d+)\.(\d+)$/);
      if (match) {
        var govPrefix = match[1];
        var seqNum = parseInt(match[2], 10);
        if (!seqMap[govPrefix] || seqNum > seqMap[govPrefix]) {
          seqMap[govPrefix] = seqNum;
        }
      }
    }
  }
  return seqMap;
}

/**
 * تجميع باقي البنود الـ 16 (شاملة سجل التواصل الأول والثاني) في نص منظم لعمود تفاصيل
 */
function buildDetailsText_(rowObj, headers) {
  var excludedNorms = CONFIG.EXTERNAL_DIRECT_FIELDS.map(normalizeArabic_);
  excludedNorms.push(normalizeArabic_('تم'));
  excludedNorms.push(normalizeArabic_('ارسال الى أدارة التطوع'));
  excludedNorms.push(normalizeArabic_('ارسال الى ادارة التطوع'));
  excludedNorms.push(normalizeArabic_('تفاصيل'));

  var lines = [];
  for (var i = 0; i < headers.length; i++) {
    var h = headers[i];
    if (!h) continue;
    if (excludedNorms.indexOf(normalizeArabic_(h)) !== -1) continue;
    var val = rowObj[h];
    if (val === true) val = 'نعم';
    if (val === false) val = 'لا';
    var strVal = val === null || val === undefined ? '' : String(val).trim();
    if (strVal !== '') {
      lines.push(h + ': ' + strVal);
    }
  }
  return lines.join('\n');
}

/**
 * الترحيل النهائي للمقبولين لشيت إدارة التطوع الخارجي (مطابق لدالة transferAcceptedVolunteers)
 */
function transferAcceptedVolunteers_() {
  var primarySS = getPrimarySpreadsheet_();
  var externalSS = getExternalSpreadsheet_();

  var acceptedData = readSheetData_(primarySS, CONFIG.SHEETS.ACCEPTED);
  var archiveData = readSheetData_(primarySS, CONFIG.SHEETS.ARCHIVE);
  var externalData = readSheetData_(externalSS, CONFIG.EXTERNAL_SHEETS.MAIN_VOLUNTEERING);

  var maxSeqMap = buildMaxCodeSequenceMap_(externalSS);
  var rowsToDelete = [];
  var transferred = [];
  var skipped = 0;

  for (var i = 0; i < acceptedData.rows.length; i++) {
    var entry = acceptedData.rows[i];
    var row = entry.data;

    var dept = String(getField_(row, acceptedData.headers, 'الادارة التابع لها') || '').trim();
    var sendFlag = toBool_(getField_(row, acceptedData.headers, 'ارسال الى أدارة التطوع'));
    var status = isValidStatus_(getField_(row, acceptedData.headers, 'الحالة'));
    var reason = String(getField_(row, acceptedData.headers, 'السبب') || '').trim();
    var interviewConfirmed = toBool_(getField_(row, acceptedData.headers, 'تأكيد المقابلة'));
    var decisionConfirmed = hasDecisionConfirmation_(getField_(row, acceptedData.headers, 'تأكيد القرار'));
    var governorate = getGovernorateValue_(row, acceptedData.headers);

    if (
      !dept ||
      !sendFlag ||
      normalizeArabic_(status) !== normalizeArabic_('قبول') ||
      !interviewConfirmed ||
      !decisionConfirmed ||
      !isApprovedGovernorate_(governorate)
    ) {
      skipped++;
      continue;
    }

    var govCode = getGovernorateCode_(governorate);
    if (!govCode) {
      skipped++;
      continue;
    }

    var nextSeq = (maxSeqMap[govCode] || 0) + 1;
    maxSeqMap[govCode] = nextSeq;
    var generatedCode = govCode + '.' + nextSeq;

    setField_(row, acceptedData.headers, 'ارسال الى أدارة التطوع', 'نعم');
    var detailsText = buildDetailsText_(row, acceptedData.headers);

    var externalRowObj = {
      'الاسم': getField_(row, acceptedData.headers, 'الاسم'),
      'رقم الهاتف': getField_(row, acceptedData.headers, 'رقم الهاتف'),
      'رقم الواتساب': getField_(row, acceptedData.headers, 'رقم الواتساب'),
      'عنوان البريد الإلكتروني': getField_(row, acceptedData.headers, 'عنوان البريد الإلكتروني'),
      'الكود': generatedCode,
      'الحالة': 'قبول',
      'السبب': reason,
      'الادارة التابع لها': dept,
      'الأيام المتاحة للتطوع': getField_(row, acceptedData.headers, 'الأيام المتاحة للتطوع'),
      'الوقت من': formatCleanTime_(getField_(row, acceptedData.headers, 'الوقت من'), acceptedData.timeZone),
      'الوقت الى': formatCleanTime_(getField_(row, acceptedData.headers, 'الوقت الى'), acceptedData.timeZone),
      'تفاصيل': detailsText
    };

    appendMappedRow_(
      externalData.sheet,
      externalData.headers,
      externalRowObj,
      Object.keys(externalRowObj)
    );

    // ترحيل نسخة للأرشيف الداخلي: سجل ادارة التطوع
    var archiveRowObj = JSON.parse(JSON.stringify(row));
    archiveRowObj['الكود'] = generatedCode;
    archiveRowObj['تفاصيل'] = detailsText;
    archiveRowObj['تاريخ الترحيل'] = Utilities.formatDate(new Date(), 'Africa/Cairo', 'yyyy/MM/dd');
    appendMappedRow_(archiveData.sheet, archiveData.headers, archiveRowObj, acceptedData.headers.concat(['الكود', 'تفاصيل', 'تاريخ الترحيل']));

    rowsToDelete.push(entry.rowIndex);
    transferred.push({
      name: externalRowObj['الاسم'],
      code: generatedCode,
      department: dept,
      governorate: governorate
    });
  }

  deleteRowsDescending_(acceptedData.sheet, rowsToDelete);

  return {
    ok: true,
    transferredCount: transferred.length,
    skippedCount: skipped,
    transferred: transferred
  };
}

/**
 * ترحيل متطوع مقبول واحد مباشرة من صفحة "قبول" إلى شيت إدارة التطوع الخارجي
 */
function transferSingleAcceptedVolunteer_(rowIndex) {
  var primarySS = getPrimarySpreadsheet_();
  var externalSS = getExternalSpreadsheet_();

  var acceptedData = readSheetData_(primarySS, CONFIG.SHEETS.ACCEPTED);
  var entry = null;
  for (var i = 0; i < acceptedData.rows.length; i++) {
    if (acceptedData.rows[i].rowIndex === Number(rowIndex)) {
      entry = acceptedData.rows[i];
      break;
    }
  }
  if (!entry) {
    throw new Error('السجل غير موجود في صفحة "قبول" أو تم نقله بالفعل.');
  }

  var row = entry.data;
  var dept = String(getField_(row, acceptedData.headers, 'الادارة التابع لها') || '').trim();
  var status = isValidStatus_(getField_(row, acceptedData.headers, 'الحالة'));
  var reason = String(getField_(row, acceptedData.headers, 'السبب') || '').trim();
  var interviewConfirmed = toBool_(getField_(row, acceptedData.headers, 'تأكيد المقابلة'));
  var governorate = getGovernorateValue_(row, acceptedData.headers);

  if (normalizeArabic_(status) !== normalizeArabic_('قبول')) {
    throw new Error('يجب أن تكون حالة المتطوع "قبول" للنقل إلى إدارة التطوع.');
  }
  if (!dept) {
    throw new Error('يرجى تحديد الإدارة التابع لها قبل النقل لإدارة التطوع.');
  }
  if (!reason) {
    throw new Error('يرجى كتابة السبب قبل النقل لإدارة التطوع.');
  }
  if (!interviewConfirmed) {
    throw new Error('يجب تفعيل "تأكيد المقابلة" قبل النقل لإدارة التطوع.');
  }
  if (!isApprovedGovernorate_(governorate)) {
    throw new Error('المحافظة غير مدرجة ضمن المحافظات المعتمدة (القاهرة، الدقهلية، المنيا).');
  }

  var govCode = getGovernorateCode_(governorate);
  if (!govCode) {
    throw new Error('تعذر استخراج كود المحافظة.');
  }

  var archiveData = readSheetData_(primarySS, CONFIG.SHEETS.ARCHIVE);
  var externalData = readSheetData_(externalSS, CONFIG.EXTERNAL_SHEETS.MAIN_VOLUNTEERING);
  var maxSeqMap = buildMaxCodeSequenceMap_(externalSS);
  var nextSeq = (maxSeqMap[govCode] || 0) + 1;
  var generatedCode = govCode + '.' + nextSeq;

  setField_(row, acceptedData.headers, 'ارسال الى أدارة التطوع', 'نعم');
  var detailsText = buildDetailsText_(row, acceptedData.headers);

  var externalRowObj = {
    'الاسم': getField_(row, acceptedData.headers, 'الاسم'),
    'رقم الهاتف': getField_(row, acceptedData.headers, 'رقم الهاتف'),
    'رقم الواتساب': getField_(row, acceptedData.headers, 'رقم الواتساب'),
    'عنوان البريد الإلكتروني': getField_(row, acceptedData.headers, 'عنوان البريد الإلكتروني'),
    'الكود': generatedCode,
    'الحالة': 'قبول',
    'السبب': reason,
    'الادارة التابع لها': dept,
    'الأيام المتاحة للتطوع': getField_(row, acceptedData.headers, 'الأيام المتاحة للتطوع'),
    'الوقت من': formatCleanTime_(getField_(row, acceptedData.headers, 'الوقت من'), acceptedData.timeZone),
    'الوقت الى': formatCleanTime_(getField_(row, acceptedData.headers, 'الوقت الى'), acceptedData.timeZone),
    'تفاصيل': detailsText
  };

  appendMappedRow_(
    externalData.sheet,
    externalData.headers,
    externalRowObj,
    Object.keys(externalRowObj)
  );

  var archiveRowObj = JSON.parse(JSON.stringify(row));
  archiveRowObj['الكود'] = generatedCode;
  archiveRowObj['تفاصيل'] = detailsText;
  archiveRowObj['تاريخ الترحيل'] = Utilities.formatDate(new Date(), 'Africa/Cairo', 'yyyy/MM/dd');
  appendMappedRow_(
    archiveData.sheet,
    archiveData.headers,
    archiveRowObj,
    acceptedData.headers.concat(['الكود', 'تفاصيل', 'تاريخ الترحيل'])
  );

  acceptedData.sheet.deleteRow(entry.rowIndex);

  return {
    ok: true,
    name: externalRowObj['الاسم'],
    code: generatedCode,
    department: dept,
    governorate: governorate
  };
}
