import crypto from 'node:crypto';
import { CONFIG } from '../../config.js';
import {
  buildDetailsText,
  findGovernorateHeader,
  findMatchingHeader,
  formatCellForRead,
  formatCleanDate,
  formatCleanTime,
  getField,
  getGovernorateCode,
  getGovernorateValue,
  hasDecisionConfirmation,
  isApprovedGovernorate,
  isValidStatus,
  normalizeArabic,
  prepareCellForWrite,
  setField,
  toBool
} from '../../utils/formatters.js';

let cachedToken = null;
let cachedTokenExpiry = 0;

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function getAccessToken() {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && now < cachedTokenExpiry - 60) {
    return cachedToken;
  }

  if (!CONFIG.GOOGLE_SERVICE_ACCOUNT_EMAIL || !CONFIG.GOOGLE_PRIVATE_KEY) {
    throw new Error('بيانات Service Account غير مكتملة في إعدادات الخادم.');
  }

  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: CONFIG.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      scope: 'https://www.googleapis.com/auth/spreadsheets',
      aud: 'https://oauth2.googleapis.com/token',
      exp: now + 3600,
      iat: now
    })
  );
  const signingInput = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  const signature = signer
    .sign(CONFIG.GOOGLE_PRIVATE_KEY)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const jwt = `${signingInput}.${signature}`;
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt
    })
  });

  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || 'فشل الحصول على رمز الوصول من Google OAuth.');
  }
  cachedToken = data.access_token;
  cachedTokenExpiry = now + (data.expires_in || 3600);
  return cachedToken;
}

async function sheetsFetch(url, options = {}) {
  const token = await getAccessToken();
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || `خطأ من Google Sheets API (${res.status})`);
  }
  return data;
}

function colIndexToLetter(colIdx1Based) {
  let temp = colIdx1Based;
  let letter = '';
  while (temp > 0) {
    const rem = (temp - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    temp = Math.floor((temp - 1) / 26);
  }
  return letter;
}

async function getSpreadsheetMeta(spreadsheetId) {
  return sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties`
  );
}

async function readSheet(spreadsheetId, sheetName) {
  const encodedRange = encodeURIComponent(`'${sheetName}'`);
  const data = await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodedRange}?valueRenderOption=FORMATTED_VALUE`
  );
  const values = data.values || [];
  if (values.length === 0) {
    return { headers: [], rows: [] };
  }
  const headers = values[0].map((h) => String(h).trim());
  const rows = [];
  for (let r = 1; r < values.length; r++) {
    const raw = values[r] || [];
    const isEmpty = raw.every((c) => c === '' || c === null || c === undefined);
    if (isEmpty) continue;
    const obj = {};
    for (let c = 0; c < headers.length; c++) {
      const h = headers[c];
      if (!h) continue;
      obj[h] = formatCellForRead(h, raw[c] ?? '');
    }
    rows.push({ rowIndex: r + 1, data: obj });
  }
  return { headers, rows };
}

async function appendMappedRow(spreadsheetId, sheetName, targetHeaders, sourceObj, sourceHeaders) {
  const rowValues = targetHeaders.map((h) => {
    let val = Object.prototype.hasOwnProperty.call(sourceObj, h)
      ? sourceObj[h]
      : getField(sourceObj, sourceHeaders || Object.keys(sourceObj), h);
    if (
      (val === '' || val === null || val === undefined) &&
      (normalizeArabic(h) === normalizeArabic('المحافظة') ||
        normalizeArabic(h) === normalizeArabic('المحافظة التي ترغب للتطوع بها'))
    ) {
      val = getGovernorateValue(sourceObj, sourceHeaders);
    }
    let prepared = prepareCellForWrite(h, val);
    const norm = normalizeArabic(h);
    // كتابة الوقت والتاريخ بنمط النص الصريح عند استخدام USER_ENTERED عبر بادئة ' أو RAW
    if (
      (norm === normalizeArabic('الوقت من') ||
        norm === normalizeArabic('الوقت الى') ||
        norm === normalizeArabic('تاريخ التواصل الاول') ||
        norm === normalizeArabic('تاريخ التواصل الثانى') ||
        norm === normalizeArabic('تاريخ التواصل الثاني')) &&
      prepared
    ) {
      return String(prepared);
    }
    return prepared;
  });

  const encodedRange = encodeURIComponent(`'${sheetName}'!A1`);
  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodedRange}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      body: JSON.stringify({ values: [rowValues] })
    }
  );
}

async function updateRowFields(spreadsheetId, sheetName, headers, rowIndex, updates) {
  const data = [];
  for (const [k, v] of Object.entries(updates || {})) {
    let matched = findMatchingHeader(headers, k);
    if (!matched && normalizeArabic(k) === normalizeArabic('المحافظة')) {
      matched = findGovernorateHeader(headers);
    }
    if (!matched) continue;
    const colIdx = headers.indexOf(matched) + 1;
    if (colIdx < 1) continue;
    const colLetter = colIndexToLetter(colIdx);
    const prepared = prepareCellForWrite(matched, v);
    data.push({
      range: `'${sheetName}'!${colLetter}${rowIndex}`,
      values: [[prepared]]
    });
  }
  if (data.length === 0) return;

  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data
      })
    }
  );
}

async function deleteRowsDescending(spreadsheetId, sheetName, rowIndices) {
  if (!rowIndices.length) return;
  const meta = await getSpreadsheetMeta(spreadsheetId);
  const sheetProp = meta.sheets?.find((s) => s.properties.title === sheetName)?.properties;
  if (!sheetProp) throw new Error(`الصفحة غير موجودة: ${sheetName}`);
  const sheetId = sheetProp.sheetId;

  const sorted = [...rowIndices].sort((a, b) => b - a);
  const requests = sorted
    .filter((r) => r >= 2)
    .map((r) => ({
      deleteDimension: {
        range: {
          sheetId,
          dimension: 'ROWS',
          startIndex: r - 1,
          endIndex: r
        }
      }
    }));

  if (!requests.length) return;
  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
    {
      method: 'POST',
      body: JSON.stringify({ requests })
    }
  );
}

async function ensurePermissionsSheet() {
  const meta = await getSpreadsheetMeta(CONFIG.PRIMARY_SPREADSHEET_ID);
  const exists = meta.sheets?.some((s) => s.properties.title === CONFIG.SHEETS.PERMISSIONS);
  if (!exists) {
    await sheetsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${CONFIG.PRIMARY_SPREADSHEET_ID}:batchUpdate`,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: [{ addSheet: { properties: { title: CONFIG.SHEETS.PERMISSIONS } } }]
        })
      }
    );
    const encodedRange = encodeURIComponent(`'${CONFIG.SHEETS.PERMISSIONS}'!A1`);
    await sheetsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${CONFIG.PRIMARY_SPREADSHEET_ID}/values/${encodedRange}?valueInputOption=RAW`,
      {
        method: 'PUT',
        body: JSON.stringify({
          values: [
            CONFIG.PERMISSION_HEADERS,
            [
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
            ]
          ]
        })
      }
    );
  }
}

function getPermField(rowObj, headers, names) {
  for (const name of names) {
    if (Object.prototype.hasOwnProperty.call(rowObj, name)) return rowObj[name];
    if (headers) {
      const matched = findMatchingHeader(headers, name);
      if (matched && Object.prototype.hasOwnProperty.call(rowObj, matched)) return rowObj[matched];
    }
  }
  return '';
}

function parseUserRow(rowObj, rowIndex, headers) {
  const role = String(getPermField(rowObj, headers, ['الدور الوظيفي']) || '').trim();
  const rawEditDecision = getPermField(rowObj, headers, [
    'صلاحية تعديل القرار والحالة',
    'صلاحية تعديل القرار والحالة والنقل (نقل / تم)',
    'صلاحية تعديل القرار والحالة والنقل'
  ]);
  const isCoord = normalizeArabic(role) === normalizeArabic('منسق التطوع');
  const editDecision =
    rawEditDecision === '' || rawEditDecision === null || rawEditDecision === undefined
      ? isCoord
      : toBool(rawEditDecision);

  return {
    rowIndex,
    name: String(getPermField(rowObj, headers, ['الاسم']) || '').trim(),
    username: String(getPermField(rowObj, headers, ['اسم المستخدم']) || '').trim(),
    password: String(getPermField(rowObj, headers, ['كلمة المرور']) || '').trim(),
    role,
    department: String(getPermField(rowObj, headers, ['الإدارة المحددة', 'الادارة المحددة']) || '').trim(),
    permissions: {
      form: toBool(getPermField(rowObj, headers, ['صلاحية استمارة تطوع'])),
      accepted: toBool(getPermField(rowObj, headers, ['صلاحية قبول'])),
      rejected: toBool(getPermField(rowObj, headers, ['صلاحية رفض'])),
      postponed: toBool(getPermField(rowObj, headers, ['صلاحية تأجيل'])),
      archive: toBool(getPermField(rowObj, headers, ['صلاحية سجل ادارة التطوع', 'صلاحية سجل إدارة التطوع'])),
      editDecision,
      batchTransfer: toBool(getPermField(rowObj, headers, ['صلاحية النقل الجماعي'])),
      exportToDept: toBool(getPermField(rowObj, headers, ['صلاحية الترحيل للإدارة', 'صلاحية الترحيل للادارة']))
    },
    status: String(getPermField(rowObj, headers, ['حالة الحساب']) || 'نشط').trim()
  };
}

export const googleSheetsAdapter = {
  mode: 'sheets_api',

  async listUsers() {
    await ensurePermissionsSheet();
    const data = await readSheet(CONFIG.PRIMARY_SPREADSHEET_ID, CONFIG.SHEETS.PERMISSIONS);
    return data.rows.map((r) => parseUserRow(r.data, r.rowIndex, data.headers));
  },

  async authenticate(username, password) {
    const u = String(username || '').trim();
    const p = String(password || '').trim();
    if (!u || !p) return { ok: false, message: 'يرجى إدخال اسم المستخدم وكلمة المرور.' };

    const users = await this.listUsers();
    const found = users.find((x) => x.username.toLowerCase() === u.toLowerCase());

    if (!found && u.toLowerCase() === CONFIG.DEFAULT_OWNER.username && p === CONFIG.DEFAULT_OWNER.password) {
      return {
        ok: true,
        user: {
          name: CONFIG.DEFAULT_OWNER.name,
          username: CONFIG.DEFAULT_OWNER.username,
          role: CONFIG.DEFAULT_OWNER.role,
          department: 'الكل',
          permissions: {
            form: true,
            accepted: true,
            rejected: true,
            postponed: true,
            archive: true,
            editDecision: true,
            batchTransfer: true,
            exportToDept: true
          },
          status: 'نشط'
        }
      };
    }

    if (!found || found.password !== p) {
      return { ok: false, message: 'اسم المستخدم أو كلمة المرور غير صحيحة.' };
    }

    const normStatus = normalizeArabic(found.status);
    if (normStatus === 'معطل' || normStatus === 'موقوف' || normStatus === 'false') {
      return { ok: false, message: 'هذا الحساب معطل حالياً.' };
    }

    const { password: _pw, ...safeUser } = found;
    if (normalizeArabic(safeUser.role) === normalizeArabic('مالك النظام')) {
      safeUser.permissions = {
        form: true,
        accepted: true,
        rejected: true,
        postponed: true,
        archive: true,
        editDecision: true,
        batchTransfer: true,
        exportToDept: true
      };
    }
    return { ok: true, user: safeUser };
  },

  async upsertUser(payload, actorRole) {
    await ensurePermissionsSheet();
    const data = await readSheet(CONFIG.PRIMARY_SPREADSHEET_ID, CONFIG.SHEETS.PERMISSIONS);
    const targetUsername = String(payload.username || '').trim();
    if (!targetUsername) throw new Error('اسم المستخدم مطلوب.');

    const normActor = normalizeArabic(actorRole);
    const normTarget = normalizeArabic(payload.role);
    if (normActor === normalizeArabic('مسؤول التطوع')) {
      if (normTarget !== normalizeArabic('منسق التطوع') && normTarget !== normalizeArabic('مسؤول إدارة')) {
        throw new Error('صلاحيتك تتيح إدارة منسق التطوع ومسؤول الإدارة فقط.');
      }
    }

    const existing = data.rows.find(
      (r) => String(r.data['اسم المستخدم'] || '').trim().toLowerCase() === targetUsername.toLowerCase()
    );

    const perms = payload.permissions || {};
    const rowObj = {
      'الاسم': String(payload.name || '').trim(),
      'اسم المستخدم': targetUsername,
      'كلمة المرور': String(payload.password || (existing ? existing.data['كلمة المرور'] : '')).trim(),
      'الدور الوظيفي': String(payload.role || '').trim(),
      'الإدارة المحددة': String(payload.department || '').trim(),
      'صلاحية استمارة تطوع': Boolean(perms.form),
      'صلاحية قبول': Boolean(perms.accepted),
      'صلاحية رفض': Boolean(perms.rejected),
      'صلاحية تأجيل': Boolean(perms.postponed),
      'صلاحية سجل ادارة التطوع': Boolean(perms.archive),
      'صلاحية تعديل القرار والحالة': Boolean(perms.editDecision),
      'صلاحية النقل الجماعي': Boolean(perms.batchTransfer),
      'صلاحية الترحيل للإدارة': Boolean(perms.exportToDept),
      'حالة الحساب': String(payload.status || 'نشط').trim()
    };

    if (!rowObj['كلمة المرور']) throw new Error('كلمة المرور مطلوبة للمستخدم الجديد.');

    if (existing) {
      await updateRowFields(CONFIG.PRIMARY_SPREADSHEET_ID, CONFIG.SHEETS.PERMISSIONS, data.headers, existing.rowIndex, rowObj);
      return { ok: true, action: 'updated', username: targetUsername };
    } else {
      await appendMappedRow(CONFIG.PRIMARY_SPREADSHEET_ID, CONFIG.SHEETS.PERMISSIONS, data.headers, rowObj, CONFIG.PERMISSION_HEADERS);
      return { ok: true, action: 'created', username: targetUsername };
    }
  },

  async deleteUser(targetUsername, actorRole) {
    const data = await readSheet(CONFIG.PRIMARY_SPREADSHEET_ID, CONFIG.SHEETS.PERMISSIONS);
    const existing = data.rows.find(
      (r) => String(r.data['اسم المستخدم'] || '').trim().toLowerCase() === String(targetUsername).trim().toLowerCase()
    );
    if (!existing) throw new Error('المستخدم غير موجود.');
    const targetRole = normalizeArabic(existing.data['الدور الوظيفي']);
    if (targetRole === normalizeArabic('مالك النظام')) throw new Error('لا يمكن حذف مالك النظام.');
    if (
      normalizeArabic(actorRole) === normalizeArabic('مسؤول التطوع') &&
      targetRole !== normalizeArabic('منسق التطوع') &&
      targetRole !== normalizeArabic('مسؤول إدارة')
    ) {
      throw new Error('صلاحيتك لا تسمح بحذف هذا المستخدم.');
    }
    await deleteRowsDescending(CONFIG.PRIMARY_SPREADSHEET_ID, CONFIG.SHEETS.PERMISSIONS, [existing.rowIndex]);
    return { ok: true, deleted: targetUsername };
  },

  async getSheet(sheetName) {
    const data = await readSheet(CONFIG.PRIMARY_SPREADSHEET_ID, sheetName);
    return { sheetName, ...data };
  },

  async updateRow(sheetName, rowIndex, updates) {
    const data = await readSheet(CONFIG.PRIMARY_SPREADSHEET_ID, sheetName);
    await updateRowFields(CONFIG.PRIMARY_SPREADSHEET_ID, sheetName, data.headers, Number(rowIndex), updates);
    return { ok: true, rowIndex: Number(rowIndex) };
  },

  async singleTransfer(sheetName, rowIndex) {
    const sourceData = await readSheet(CONFIG.PRIMARY_SPREADSHEET_ID, sheetName);
    const entry = sourceData.rows.find((r) => r.rowIndex === Number(rowIndex));
    if (!entry) throw new Error('الصف غير موجود أو تم نقله بالفعل.');

    const row = entry.data;
    const status = isValidStatus(getField(row, sourceData.headers, 'الحالة'));
    const reason = String(getField(row, sourceData.headers, 'السبب') || '').trim();
    if (!status || !reason) {
      await updateRowFields(CONFIG.PRIMARY_SPREADSHEET_ID, sheetName, sourceData.headers, entry.rowIndex, { 'تم': false });
      throw new Error('يجب تحديد الحالة (قبول / رفض / تأجيل) وكتابة السبب قبل النقل.');
    }
    if (normalizeArabic(status) === normalizeArabic(sheetName)) {
      await updateRowFields(CONFIG.PRIMARY_SPREADSHEET_ID, sheetName, sourceData.headers, entry.rowIndex, { 'تم': false });
      throw new Error(`المتطوع موجود بالفعل في صفحة "${status}".`);
    }

    const targetData = await readSheet(CONFIG.PRIMARY_SPREADSHEET_ID, status);
    const copy = { ...row };
    setField(copy, sourceData.headers, 'تم', false);

    await appendMappedRow(CONFIG.PRIMARY_SPREADSHEET_ID, status, targetData.headers, copy, sourceData.headers);
    await deleteRowsDescending(CONFIG.PRIMARY_SPREADSHEET_ID, sheetName, [entry.rowIndex]);

    return { ok: true, movedCount: 1, from: sheetName, to: status, volunteerName: getField(row, sourceData.headers, 'الاسم') };
  },

  async batchTransferForm() {
    const sourceData = await readSheet(CONFIG.PRIMARY_SPREADSHEET_ID, CONFIG.SHEETS.FORM);
    const targets = {};
    for (const st of CONFIG.VALID_STATUSES) {
      targets[st] = await readSheet(CONFIG.PRIMARY_SPREADSHEET_ID, st);
    }

    const rowsToDelete = [];
    const summary = { 'قبول': 0, 'رفض': 0, 'تأجيل': 0 };
    let skipped = 0;

    for (const entry of sourceData.rows) {
      const row = entry.data;
      const status = isValidStatus(getField(row, sourceData.headers, 'الحالة'));
      const reason = String(getField(row, sourceData.headers, 'السبب') || '').trim();
      const interviewConfirmed = toBool(getField(row, sourceData.headers, 'تأكيد المقابلة'));
      const decisionConfirmed = hasDecisionConfirmation(getField(row, sourceData.headers, 'تأكيد القرار'));

      if (!status || !reason || !interviewConfirmed || !decisionConfirmed) {
        skipped++;
        continue;
      }

      const copy = { ...row };
      setField(copy, sourceData.headers, 'تم', false);
      await appendMappedRow(CONFIG.PRIMARY_SPREADSHEET_ID, status, targets[status].headers, copy, sourceData.headers);
      rowsToDelete.push(entry.rowIndex);
      summary[status]++;
    }

    await deleteRowsDescending(CONFIG.PRIMARY_SPREADSHEET_ID, CONFIG.SHEETS.FORM, rowsToDelete);
    return { ok: true, totalMoved: rowsToDelete.length, skipped, breakdown: summary };
  },

  async batchTransferStatus() {
    const statusSheets = [CONFIG.SHEETS.ACCEPTED, CONFIG.SHEETS.REJECTED, CONFIG.SHEETS.POSTPONED];
    const cache = {};
    for (const name of statusSheets) {
      cache[name] = await readSheet(CONFIG.PRIMARY_SPREADSHEET_ID, name);
    }

    let totalMoved = 0;
    const movements = [];

    for (const currentSheetName of statusSheets) {
      const sourceData = cache[currentSheetName];
      const rowsToDelete = [];

      for (const entry of sourceData.rows) {
        const row = entry.data;
        const newStatus = isValidStatus(getField(row, sourceData.headers, 'الحالة'));
        const reason = String(getField(row, sourceData.headers, 'السبب') || '').trim();
        const interviewConfirmed = toBool(getField(row, sourceData.headers, 'تأكيد المقابلة'));
        const decisionConfirmed = hasDecisionConfirmation(getField(row, sourceData.headers, 'تأكيد القرار'));

        if (!newStatus || normalizeArabic(newStatus) === normalizeArabic(currentSheetName)) continue;
        if (!reason || !interviewConfirmed || !decisionConfirmed) continue;

        const copy = { ...row };
        setField(copy, sourceData.headers, 'تم', false);
        await appendMappedRow(CONFIG.PRIMARY_SPREADSHEET_ID, newStatus, cache[newStatus].headers, copy, sourceData.headers);
        rowsToDelete.push(entry.rowIndex);
        totalMoved++;
        movements.push({ name: getField(row, sourceData.headers, 'الاسم'), from: currentSheetName, to: newStatus });
      }

      await deleteRowsDescending(CONFIG.PRIMARY_SPREADSHEET_ID, currentSheetName, rowsToDelete);
    }

    return { ok: true, totalMoved, movements };
  },

  async transferAccepted() {
    const acceptedData = await readSheet(CONFIG.PRIMARY_SPREADSHEET_ID, CONFIG.SHEETS.ACCEPTED);
    const archiveData = await readSheet(CONFIG.PRIMARY_SPREADSHEET_ID, CONFIG.SHEETS.ARCHIVE);
    const externalData = await readSheet(CONFIG.EXTERNAL_SPREADSHEET_ID, CONFIG.EXTERNAL_SHEETS.MAIN_VOLUNTEERING);

    // مسح جميع صفحات الشيت الخارجي لحساب أعلى رقم تسلسلي لكل محافظة
    const extMeta = await getSpreadsheetMeta(CONFIG.EXTERNAL_SPREADSHEET_ID);
    const maxSeqMap = {};
    for (const s of extMeta.sheets || []) {
      const title = s.properties.title;
      const sheetObj = title === CONFIG.EXTERNAL_SHEETS.MAIN_VOLUNTEERING
        ? externalData
        : await readSheet(CONFIG.EXTERNAL_SPREADSHEET_ID, title);
      for (const r of sheetObj.rows) {
        const code = String(getField(r.data, sheetObj.headers, 'الكود') || '').trim();
        const match = code.match(/^(\d+)\.(\d+)$/);
        if (match) {
          const prefix = match[1];
          const seq = parseInt(match[2], 10);
          if (!maxSeqMap[prefix] || seq > maxSeqMap[prefix]) maxSeqMap[prefix] = seq;
        }
      }
    }

    const rowsToDelete = [];
    const transferred = [];
    let skippedCount = 0;

    for (const entry of acceptedData.rows) {
      const row = entry.data;
      const dept = String(getField(row, acceptedData.headers, 'الادارة التابع لها') || '').trim();
      const sendFlag = toBool(getField(row, acceptedData.headers, 'ارسال الى أدارة التطوع'));
      const status = isValidStatus(getField(row, acceptedData.headers, 'الحالة'));
      const reason = String(getField(row, acceptedData.headers, 'السبب') || '').trim();
      const interviewConfirmed = toBool(getField(row, acceptedData.headers, 'تأكيد المقابلة'));
      const decisionConfirmed = hasDecisionConfirmation(getField(row, acceptedData.headers, 'تأكيد القرار'));
      const governorate = getGovernorateValue(row, acceptedData.headers);

      if (
        !dept ||
        !sendFlag ||
        normalizeArabic(status) !== normalizeArabic('قبول') ||
        !interviewConfirmed ||
        !decisionConfirmed ||
        !isApprovedGovernorate(governorate)
      ) {
        skippedCount++;
        continue;
      }

      const govCode = getGovernorateCode(governorate);
      if (!govCode) {
        skippedCount++;
        continue;
      }

      const nextSeq = (maxSeqMap[govCode] || 0) + 1;
      maxSeqMap[govCode] = nextSeq;
      const generatedCode = `${govCode}.${nextSeq}`;
      setField(row, acceptedData.headers, 'ارسال الى أدارة التطوع', 'نعم');
      const detailsText = buildDetailsText(row, acceptedData.headers);

      const externalRowObj = {
        'الاسم': getField(row, acceptedData.headers, 'الاسم'),
        'رقم الهاتف': getField(row, acceptedData.headers, 'رقم الهاتف'),
        'رقم الواتساب': getField(row, acceptedData.headers, 'رقم الواتساب'),
        'عنوان البريد الإلكتروني': getField(row, acceptedData.headers, 'عنوان البريد الإلكتروني'),
        'الكود': generatedCode,
        'الحالة': 'قبول',
        'السبب': reason,
        'الادارة التابع لها': dept,
        'الأيام المتاحة للتطوع': getField(row, acceptedData.headers, 'الأيام المتاحة للتطوع'),
        'الوقت من': formatCleanTime(getField(row, acceptedData.headers, 'الوقت من')),
        'الوقت الى': formatCleanTime(getField(row, acceptedData.headers, 'الوقت الى')),
        'تفاصيل': detailsText
      };

      await appendMappedRow(
        CONFIG.EXTERNAL_SPREADSHEET_ID,
        CONFIG.EXTERNAL_SHEETS.MAIN_VOLUNTEERING,
        externalData.headers,
        externalRowObj,
        Object.keys(externalRowObj)
      );

      const archiveRowObj = {
        ...row,
        'الكود': generatedCode,
        'تفاصيل': detailsText,
        'تاريخ الترحيل': formatCleanDate(new Date())
      };
      await appendMappedRow(
        CONFIG.PRIMARY_SPREADSHEET_ID,
        CONFIG.SHEETS.ARCHIVE,
        archiveData.headers,
        archiveRowObj,
        [...acceptedData.headers, 'الكود', 'تفاصيل', 'تاريخ الترحيل']
      );

      rowsToDelete.push(entry.rowIndex);
      transferred.push({
        name: externalRowObj['الاسم'],
        code: generatedCode,
        department: dept,
        governorate
      });
    }

    await deleteRowsDescending(CONFIG.PRIMARY_SPREADSHEET_ID, CONFIG.SHEETS.ACCEPTED, rowsToDelete);
    return { ok: true, transferredCount: transferred.length, skippedCount, transferred };
  },

  async transferSingleAccepted(rowIndex) {
    const acceptedData = await readSheet(CONFIG.PRIMARY_SPREADSHEET_ID, CONFIG.SHEETS.ACCEPTED);
    const entry = acceptedData.rows.find((r) => r.rowIndex === Number(rowIndex));
    if (!entry) throw new Error('السجل غير موجود في صفحة "قبول" أو تم نقله بالفعل.');

    const row = entry.data;
    const dept = String(getField(row, acceptedData.headers, 'الادارة التابع لها') || '').trim();
    const status = isValidStatus(getField(row, acceptedData.headers, 'الحالة'));
    const reason = String(getField(row, acceptedData.headers, 'السبب') || '').trim();
    const interviewConfirmed = toBool(getField(row, acceptedData.headers, 'تأكيد المقابلة'));
    const governorate = getGovernorateValue(row, acceptedData.headers);

    if (normalizeArabic(status) !== normalizeArabic('قبول')) {
      throw new Error('يجب أن تكون حالة المتطوع "قبول" للنقل إلى إدارة التطوع.');
    }
    if (!dept) throw new Error('يرجى تحديد الإدارة التابع لها قبل النقل لإدارة التطوع.');
    if (!reason) throw new Error('يرجى كتابة السبب قبل النقل لإدارة التطوع.');
    if (!interviewConfirmed) throw new Error('يجب تفعيل "تأكيد المقابلة" قبل النقل لإدارة التطوع.');
    if (!isApprovedGovernorate(governorate)) {
      throw new Error('المحافظة غير مدرجة ضمن المحافظات المعتمدة (القاهرة، الدقهلية، المنيا).');
    }

    const govCode = getGovernorateCode(governorate);
    if (!govCode) throw new Error('تعذر استخراج كود المحافظة.');

    const archiveData = await readSheet(CONFIG.PRIMARY_SPREADSHEET_ID, CONFIG.SHEETS.ARCHIVE);
    const externalData = await readSheet(CONFIG.EXTERNAL_SPREADSHEET_ID, CONFIG.EXTERNAL_SHEETS.MAIN_VOLUNTEERING);
    const extMeta = await getSpreadsheetMeta(CONFIG.EXTERNAL_SPREADSHEET_ID);
    const maxSeqMap = {};
    for (const s of extMeta.sheets || []) {
      const title = s.properties.title;
      const sheetObj = title === CONFIG.EXTERNAL_SHEETS.MAIN_VOLUNTEERING
        ? externalData
        : await readSheet(CONFIG.EXTERNAL_SPREADSHEET_ID, title);
      for (const r of sheetObj.rows) {
        const code = String(getField(r.data, sheetObj.headers, 'الكود') || '').trim();
        const match = code.match(/^(\d+)\.(\d+)$/);
        if (match) {
          const prefix = match[1];
          const seq = parseInt(match[2], 10);
          if (!maxSeqMap[prefix] || seq > maxSeqMap[prefix]) maxSeqMap[prefix] = seq;
        }
      }
    }

    const nextSeq = (maxSeqMap[govCode] || 0) + 1;
    const generatedCode = `${govCode}.${nextSeq}`;
    setField(row, acceptedData.headers, 'ارسال الى أدارة التطوع', 'نعم');
    const detailsText = buildDetailsText(row, acceptedData.headers);

    const externalRowObj = {
      'الاسم': getField(row, acceptedData.headers, 'الاسم'),
      'رقم الهاتف': getField(row, acceptedData.headers, 'رقم الهاتف'),
      'رقم الواتساب': getField(row, acceptedData.headers, 'رقم الواتساب'),
      'عنوان البريد الإلكتروني': getField(row, acceptedData.headers, 'عنوان البريد الإلكتروني'),
      'الكود': generatedCode,
      'الحالة': 'قبول',
      'السبب': reason,
      'الادارة التابع لها': dept,
      'الأيام المتاحة للتطوع': getField(row, acceptedData.headers, 'الأيام المتاحة للتطوع'),
      'الوقت من': formatCleanTime(getField(row, acceptedData.headers, 'الوقت من')),
      'الوقت الى': formatCleanTime(getField(row, acceptedData.headers, 'الوقت الى')),
      'تفاصيل': detailsText
    };

    await appendMappedRow(
      CONFIG.EXTERNAL_SPREADSHEET_ID,
      CONFIG.EXTERNAL_SHEETS.MAIN_VOLUNTEERING,
      externalData.headers,
      externalRowObj,
      Object.keys(externalRowObj)
    );

    const archiveRowObj = {
      ...row,
      'الكود': generatedCode,
      'تفاصيل': detailsText,
      'تاريخ الترحيل': formatCleanDate(new Date())
    };
    await appendMappedRow(
      CONFIG.PRIMARY_SPREADSHEET_ID,
      CONFIG.SHEETS.ARCHIVE,
      archiveData.headers,
      archiveRowObj,
      [...acceptedData.headers, 'الكود', 'تفاصيل', 'تاريخ الترحيل']
    );

    await deleteRowsDescending(CONFIG.PRIMARY_SPREADSHEET_ID, CONFIG.SHEETS.ACCEPTED, [entry.rowIndex]);
    return { ok: true, name: externalRowObj['الاسم'], code: generatedCode, department: dept, governorate };
  },

  async listExternalModules() {
    return [
      {
        id: 'main_volunteering',
        title: 'إدارة التطوع (الصفحة الرئيسية)',
        sheetName: CONFIG.EXTERNAL_SHEETS.MAIN_VOLUNTEERING,
        phase: 1,
        enabled: true
      }
    ];
  },

  async getExternalSheet(moduleId) {
    const modules = await this.listExternalModules();
    const mod = modules.find((m) => m.id === (moduleId || 'main_volunteering'));
    if (!mod) throw new Error('الوحدة غير موجودة.');
    const data = await readSheet(CONFIG.EXTERNAL_SPREADSHEET_ID, mod.sheetName);
    return { module: mod, ...data };
  }
};
