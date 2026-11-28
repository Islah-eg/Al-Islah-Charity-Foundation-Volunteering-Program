/**
 * 07_WebAppController.gs
 * نقطة الاتصال الآمنة لطبقة الـ Backend (doPost / doGet) بصلاحيات المالك
 * تدعم الربط المباشر مع الواجهة الأمامية (GitHub Pages) عبر route/method/token
 * كما تحافظ على التوافق الكامل مع طلبات خادم Node.js التقليدية عبر action/payload
 */

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function makeHttpError_(statusCode, message) {
  var err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function safeDecodeUri_(val) {
  var str = String(val || '');
  try {
    return decodeURIComponent(str);
  } catch (e) {
    return str;
  }
}

function getGasConnectionInfo_() {
  return {
    mode: 'gas',
    label: 'متصل مباشرة بـ Google Apps Script',
    twoWaySync: true
  };
}

function getSessionSecret_() {
  var props = PropertiesService.getScriptProperties();
  return (
    props.getProperty('SESSION_SECRET') ||
    props.getProperty('API_SECRET_KEY') ||
    CONFIG.FALLBACK_API_SECRET
  );
}

function base64UrlEncodeBytes_(bytes) {
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');
}

function base64UrlEncodeStr_(str) {
  var bytes = Utilities.newBlob(String(str), 'text/plain', 'tmp').getBytes();
  return base64UrlEncodeBytes_(bytes);
}

function base64UrlDecodeStr_(b64) {
  var s = String(b64 || '');
  while (s.length % 4 !== 0) {
    s += '=';
  }
  var bytes = Utilities.base64DecodeWebSafe(s);
  return Utilities.newBlob(bytes).getDataAsString('UTF-8');
}

function signTokenPayload_(payloadB64) {
  var sigBytes = Utilities.computeHmacSha256Signature(payloadB64, getSessionSecret_());
  return base64UrlEncodeBytes_(sigBytes);
}

function safeStrEqual_(a, b) {
  var sa = String(a || '');
  var sb = String(b || '');
  if (sa.length !== sb.length) return false;
  var diff = 0;
  for (var i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

function createSessionToken_(user) {
  var ttlMs = 12 * 60 * 60 * 1000;
  var payload = {
    username: user.username,
    role: user.role,
    exp: new Date().getTime() + ttlMs
  };
  var payloadB64 = base64UrlEncodeStr_(JSON.stringify(payload));
  var sig = signTokenPayload_(payloadB64);
  return payloadB64 + '.' + sig;
}

function verifySessionToken_(token) {
  if (!token || typeof token !== 'string' || token.indexOf('.') === -1) return null;
  var parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  var expectedSig = signTokenPayload_(parts[0]);
  if (!safeStrEqual_(parts[1], expectedSig)) return null;
  try {
    var parsed = JSON.parse(base64UrlDecodeStr_(parts[0]));
    if (!parsed || !parsed.exp || new Date().getTime() > Number(parsed.exp)) {
      return null;
    }
    return parsed;
  } catch (e) {
    return null;
  }
}

function isOwnerUser_(user) {
  return Boolean(user && normalizeArabic_(user.role) === normalizeArabic_('مالك النظام'));
}

function isVolunteerManagerUser_(user) {
  return Boolean(user && normalizeArabic_(user.role) === normalizeArabic_('مسؤول التطوع'));
}

function isDepartmentManagerUser_(user) {
  return Boolean(user && normalizeArabic_(user.role) === normalizeArabic_('مسؤول إدارة'));
}

function canManageUsers_(user) {
  return isOwnerUser_(user) || isVolunteerManagerUser_(user);
}

function getOperationalSheetsList_() {
  return [
    CONFIG.SHEETS.FORM,
    CONFIG.SHEETS.ACCEPTED,
    CONFIG.SHEETS.REJECTED,
    CONFIG.SHEETS.POSTPONED,
    CONFIG.SHEETS.ARCHIVE
  ];
}

function canAccessSheet_(user, sheetName) {
  if (!user) return false;
  if (isOwnerUser_(user)) return true;
  var map = {};
  map[CONFIG.SHEETS.FORM] = 'form';
  map[CONFIG.SHEETS.ACCEPTED] = 'accepted';
  map[CONFIG.SHEETS.REJECTED] = 'rejected';
  map[CONFIG.SHEETS.POSTPONED] = 'postponed';
  map[CONFIG.SHEETS.ARCHIVE] = 'archive';
  var key = map[sheetName];
  if (!key) return false;
  return Boolean(user.permissions && user.permissions[key]);
}

function canEditDecision_(user) {
  if (!user) return false;
  if (isOwnerUser_(user)) return true;
  return Boolean(user.permissions && user.permissions.editDecision);
}

function canBatchTransfer_(user) {
  if (!user) return false;
  if (isOwnerUser_(user)) return true;
  return Boolean(user.permissions && user.permissions.batchTransfer);
}

function canExportToDept_(user) {
  if (!user) return false;
  if (isOwnerUser_(user)) return true;
  return Boolean(user.permissions && user.permissions.exportToDept);
}

function canViewExternalModules_(user) {
  return (
    isOwnerUser_(user) ||
    isVolunteerManagerUser_(user) ||
    canExportToDept_(user) ||
    canAccessSheet_(user, CONFIG.SHEETS.ARCHIVE)
  );
}

function filterRowsForUser_(user, rows, headers) {
  if (!user || isOwnerUser_(user) || !isDepartmentManagerUser_(user)) return rows;
  var userDept = normalizeArabic_(user.department);
  if (!userDept || userDept === normalizeArabic_('الكل')) return rows;
  return rows.filter(function (entry) {
    var rowDept = normalizeArabic_(getField_(entry.data, headers, 'الادارة التابع لها'));
    return rowDept === userDept;
  });
}

function assertRowAccessForUser_(user, rowData, headers) {
  if (!user || isOwnerUser_(user) || !isDepartmentManagerUser_(user)) return;
  var userDept = normalizeArabic_(user.department);
  if (!userDept || userDept === normalizeArabic_('الكل')) return;
  var rowDept = normalizeArabic_(getField_(rowData, headers, 'الادارة التابع لها'));
  if (rowDept !== userDept) {
    throw makeHttpError_(403, 'غير مسموح بالوصول إلى متطوع خارج إدارتك المحددة.');
  }
}

function sanitizeUpdatesForUser_(user, updates) {
  var allowDecision = canEditDecision_(user);
  var allowExport = canExportToDept_(user);
  var decisionFields = [
    normalizeArabic_('الحالة'),
    normalizeArabic_('السبب'),
    normalizeArabic_('تأكيد القرار'),
    normalizeArabic_('الادارة التابع لها'),
    normalizeArabic_('تم')
  ];
  var exportFlagFields = [
    normalizeArabic_('ارسال الى أدارة التطوع'),
    normalizeArabic_('ارسال الى ادارة التطوع')
  ];

  var safe = {};
  var keys = Object.keys(updates || {});
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    var normKey = normalizeArabic_(k);
    if (exportFlagFields.indexOf(normKey) !== -1) {
      if (allowExport) safe[k] = updates[k];
      continue;
    }
    if (decisionFields.indexOf(normKey) !== -1) {
      if (allowDecision) safe[k] = updates[k];
      continue;
    }
    safe[k] = updates[k];
  }
  return safe;
}

function requireAuthUser_(token) {
  var session = verifySessionToken_(token);
  if (!session) {
    throw makeHttpError_(401, 'يجب تسجيل الدخول أولاً.');
  }

  var users = listAllUsersInternal_();
  var userRecord = null;
  var targetUsername = String(session.username || '').trim().toLowerCase();
  for (var i = 0; i < users.length; i++) {
    if (String(users[i].username || '').trim().toLowerCase() === targetUsername) {
      userRecord = users[i];
      break;
    }
  }

  if (!userRecord && targetUsername === CONFIG.DEFAULT_OWNER.username) {
    userRecord = {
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
    };
  }

  if (!userRecord) {
    throw makeHttpError_(401, 'انتهت الجلسة أو تم حذف الحساب.');
  }

  var normStatus = normalizeArabic_(userRecord.status);
  if (normStatus === 'معطل' || normStatus === 'موقوف' || normStatus === 'false') {
    throw makeHttpError_(403, 'تم تعطيل هذا الحساب.');
  }

  var fullPermissions = isOwnerUser_(userRecord)
    ? {
        form: true,
        accepted: true,
        rejected: true,
        postponed: true,
        archive: true,
        editDecision: true,
        batchTransfer: true,
        exportToDept: true
      }
    : userRecord.permissions;

  return {
    rowIndex: userRecord.rowIndex,
    name: userRecord.name,
    username: userRecord.username,
    role: userRecord.role,
    department: userRecord.department,
    permissions: fullPermissions,
    status: userRecord.status
  };
}

function formatUsersForActor_(actor, allUsers) {
  var actorIsOwner = isOwnerUser_(actor);
  var actorIsVolMgr = isVolunteerManagerUser_(actor);
  var actorUsername = String(actor.username || '').trim().toLowerCase();
  var result = [];

  for (var i = 0; i < allUsers.length; i++) {
    var u = allUsers[i];
    var targetRoleNorm = normalizeArabic_(u.role);
    var targetIsOwner = targetRoleNorm === normalizeArabic_('مالك النظام');
    var targetIsVolMgr = targetRoleNorm === normalizeArabic_('مسؤول التطوع');
    var isSelf = String(u.username || '').trim().toLowerCase() === actorUsername;

    if (actorIsOwner) {
      result.push({
        rowIndex: u.rowIndex,
        name: u.name,
        username: u.username,
        password: u.password,
        role: u.role,
        department: u.department,
        permissions: u.permissions,
        status: u.status,
        passwordMasked: false,
        isSelf: isSelf,
        canEdit: true,
        canDelete: !targetIsOwner
      });
      continue;
    }

    if (actorIsVolMgr) {
      if (targetIsOwner) continue;

      if (targetIsVolMgr) {
        if (isSelf) {
          result.push({
            rowIndex: u.rowIndex,
            name: u.name,
            username: u.username,
            password: u.password,
            role: u.role,
            department: u.department,
            permissions: u.permissions,
            status: u.status,
            passwordMasked: false,
            isSelf: true,
            canEdit: false,
            canDelete: false
          });
        } else {
          result.push({
            rowIndex: u.rowIndex,
            name: u.name,
            username: u.username,
            password: '••••••••',
            role: u.role,
            department: u.department,
            permissions: u.permissions,
            status: u.status,
            passwordMasked: true,
            isSelf: false,
            canEdit: false,
            canDelete: false
          });
        }
        continue;
      }

      result.push({
        rowIndex: u.rowIndex,
        name: u.name,
        username: u.username,
        password: u.password,
        role: u.role,
        department: u.department,
        permissions: u.permissions,
        status: u.status,
        passwordMasked: false,
        isSelf: false,
        canEdit: true,
        canDelete: true
      });
    }
  }
  return result;
}

function isDirectWriteRoute_(route, method) {
  if (method === 'GET') return false;
  if (route === '/api/auth/login' || route === '/api/auth/logout' || route === '/api/auth/me') {
    return false;
  }
  return method === 'POST' || method === 'PATCH' || method === 'PUT' || method === 'DELETE';
}

function dispatchDirectRoute_(req, lock) {
  var rawRoute = String(req.route || req.action || '').split('?')[0].replace(/\/+$/, '') || '/';
  var method = String(req.method || 'POST').toUpperCase();
  var payload = req.payload || {};
  var params = req.params || {};
  var token = String(req.token || '').trim();

  if (isDirectWriteRoute_(rawRoute, method)) {
    lock.waitLock(25000);
  }

  // 1. الصحة العامة
  if (rawRoute === '/api/health' && method === 'GET') {
    return {
      ok: true,
      service: 'مؤسسة الإصلاح الخيرية - منظومة التطوع',
      connection: getGasConnectionInfo_()
    };
  }

  // 2. المصادقة وإدارة الجلسة
  if (rawRoute === '/api/auth/login' || req.action === 'login') {
    var authRes = authenticateUser_(payload.username, payload.password);
    if (!authRes.ok) {
      return {
        ok: false,
        status: 401,
        error: authRes.message || authRes.error || 'اسم المستخدم أو كلمة المرور غير صحيحة.'
      };
    }
    var newToken = createSessionToken_(authRes.user);
    return {
      ok: true,
      token: newToken,
      user: authRes.user,
      connection: getGasConnectionInfo_()
    };
  }

  if (rawRoute === '/api/auth/logout' || req.action === 'logout') {
    return { ok: true };
  }

  var actor = requireAuthUser_(token);

  if (rawRoute === '/api/auth/me' || req.action === 'me') {
    return {
      ok: true,
      user: actor,
      connection: getGasConnectionInfo_()
    };
  }

  if (rawRoute === '/api/auth/change-owner-password' || req.action === 'changeOwnerPassword') {
    if (!isOwnerUser_(actor)) {
      throw makeHttpError_(403, 'هذه الصلاحية متاحة لمالك النظام الأساسي فقط.');
    }
    var newPassword = String(payload.newPassword || '').trim();
    if (!newPassword || newPassword.length < 4) {
      throw makeHttpError_(400, 'كلمة المرور يجب أن لا تقل عن 4 أحرف.');
    }
    upsertUserRecord_(
      {
        name: actor.name,
        username: actor.username,
        password: newPassword,
        role: 'مالك النظام',
        department: 'الكل',
        permissions: actor.permissions,
        status: 'نشط'
      },
      actor.role
    );
    return {
      ok: true,
      message: 'تم تحديث كلمة مرور مالك النظام وحفظها في الشيت بنجاح.'
    };
  }

  // 3. مسارات المتطوعين والنقل والترحيل
  if (rawRoute === '/api/volunteers/batch-transfer/form') {
    if (!canAccessSheet_(actor, CONFIG.SHEETS.FORM) || !canBatchTransfer_(actor)) {
      throw makeHttpError_(403, 'ليس لديك صلاحية تنفيذ النقل الجماعي.');
    }
    return batchTransferVolunteers_();
  }

  if (rawRoute === '/api/volunteers/batch-transfer/status') {
    if (!canBatchTransfer_(actor)) {
      throw makeHttpError_(403, 'ليس لديك صلاحية تنفيذ النقل الجماعي.');
    }
    return batchTransferStatusSheets_();
  }

  if (rawRoute === '/api/volunteers/transfer-accepted') {
    if (!canAccessSheet_(actor, CONFIG.SHEETS.ACCEPTED) || !canExportToDept_(actor)) {
      throw makeHttpError_(403, 'ليس لديك صلاحية الترحيل لشيت إدارة التطوع.');
    }
    return transferAcceptedVolunteers_();
  }

  var sheetMatch = rawRoute.match(/^\/api\/volunteers\/sheets\/([^/]+)$/);
  if (sheetMatch && method === 'GET') {
    var sheetName = safeDecodeUri_(params.sheetName || sheetMatch[1]);
    if (getOperationalSheetsList_().indexOf(sheetName) === -1) {
      throw makeHttpError_(400, 'اسم الصفحة غير صالح.');
    }
    if (!canAccessSheet_(actor, sheetName)) {
      throw makeHttpError_(403, 'ليس لديك صلاحية عرض هذه الصفحة.');
    }
    var ssGet = getPrimarySpreadsheet_();
    var sheetDataGet = readSheetData_(ssGet, sheetName);
    var filteredGet = filterRowsForUser_(actor, sheetDataGet.rows, sheetDataGet.headers);
    return {
      ok: true,
      sheetName: sheetName,
      headers: sheetDataGet.headers,
      rows: filteredGet,
      totalBeforeFilter: sheetDataGet.rows.length,
      syncedAt: new Date().toISOString()
    };
  }

  var rowUpdateMatch = rawRoute.match(/^\/api\/volunteers\/sheets\/([^/]+)\/rows\/(\d+)$/);
  if (rowUpdateMatch && (method === 'PATCH' || method === 'PUT')) {
    var upSheetName = safeDecodeUri_(params.sheetName || rowUpdateMatch[1]);
    var upRowIndex = Number(params.rowIndex || rowUpdateMatch[2]);
    if (getOperationalSheetsList_().indexOf(upSheetName) === -1) {
      throw makeHttpError_(400, 'اسم الصفحة غير صالح.');
    }
    if (!canAccessSheet_(actor, upSheetName)) {
      throw makeHttpError_(403, 'ليس لديك صلاحية تعديل هذه الصفحة.');
    }
    var ssUpd = getPrimarySpreadsheet_();
    var currentUpd = readSheetData_(ssUpd, upSheetName);
    var targetUpdRow = null;
    for (var ur = 0; ur < currentUpd.rows.length; ur++) {
      if (currentUpd.rows[ur].rowIndex === upRowIndex) {
        targetUpdRow = currentUpd.rows[ur];
        break;
      }
    }
    if (!targetUpdRow) {
      throw makeHttpError_(404, 'الصف غير موجود، يرجى تحديث البيانات.');
    }
    assertRowAccessForUser_(actor, targetUpdRow.data, currentUpd.headers);

    var rawUpdates = payload && typeof payload.updates === 'object' && payload.updates !== null
      ? payload.updates
      : payload;
    var safeUpdates = sanitizeUpdatesForUser_(actor, rawUpdates);
    if (Object.keys(safeUpdates).length === 0) {
      throw makeHttpError_(403, 'لا توجد حقول مصرح لك بتعديلها في هذا الطلب.');
    }
    updateRowFields_(currentUpd.sheet, currentUpd.headers, upRowIndex, safeUpdates);
    return { ok: true, rowIndex: upRowIndex };
  }

  var singleTransferMatch = rawRoute.match(/^\/api\/volunteers\/sheets\/([^/]+)\/rows\/(\d+)\/transfer$/);
  if (singleTransferMatch && method === 'POST') {
    var trSheetName = safeDecodeUri_(params.sheetName || singleTransferMatch[1]);
    var trRowIndex = Number(params.rowIndex || singleTransferMatch[2]);
    if (!canAccessSheet_(actor, trSheetName) || !canEditDecision_(actor)) {
      throw makeHttpError_(403, 'ليس لديك صلاحية تعديل القرار وتنفيذ النقل الفردي.');
    }
    var ssTr = getPrimarySpreadsheet_();
    var currentTr = readSheetData_(ssTr, trSheetName);
    var targetTrRow = null;
    for (var tr = 0; tr < currentTr.rows.length; tr++) {
      if (currentTr.rows[tr].rowIndex === trRowIndex) {
        targetTrRow = currentTr.rows[tr];
        break;
      }
    }
    if (!targetTrRow) {
      throw makeHttpError_(404, 'الصف غير موجود، يرجى التحديث.');
    }
    assertRowAccessForUser_(actor, targetTrRow.data, currentTr.headers);
    return singleTransferRow_(trSheetName, trRowIndex);
  }

  var exportDeptMatch = rawRoute.match(
    /^\/api\/volunteers\/sheets\/([^/]+)\/rows\/(\d+)\/transfer-to-department$/
  );
  if (exportDeptMatch && method === 'POST') {
    var exSheetName = safeDecodeUri_(params.sheetName || exportDeptMatch[1]);
    var exRowIndex = Number(params.rowIndex || exportDeptMatch[2]);
    if (exSheetName !== CONFIG.SHEETS.ACCEPTED) {
      throw makeHttpError_(400, 'النقل إلى إدارة التطوع متاح للمتطوعين في صفحة "قبول" فقط.');
    }
    if (!canAccessSheet_(actor, CONFIG.SHEETS.ACCEPTED) || !canExportToDept_(actor)) {
      throw makeHttpError_(403, 'ليس لديك صلاحية الترحيل للإدارة.');
    }
    var ssEx = getPrimarySpreadsheet_();
    var currentEx = readSheetData_(ssEx, CONFIG.SHEETS.ACCEPTED);
    var targetExRow = null;
    for (var er = 0; er < currentEx.rows.length; er++) {
      if (currentEx.rows[er].rowIndex === exRowIndex) {
        targetExRow = currentEx.rows[er];
        break;
      }
    }
    if (!targetExRow) {
      throw makeHttpError_(404, 'السجل غير موجود في صفحة "قبول"، يرجى التحديث.');
    }
    assertRowAccessForUser_(actor, targetExRow.data, currentEx.headers);
    return transferSingleAcceptedVolunteer_(exRowIndex);
  }

  // 4. إدارة المستخدمين والصلاحيات
  if (rawRoute === '/api/users' && method === 'GET') {
    if (!canManageUsers_(actor)) {
      throw makeHttpError_(403, 'غير مصرح لك بعرض إدارة المستخدمين.');
    }
    var allUsers = listAllUsersInternal_();
    return {
      ok: true,
      users: formatUsersForActor_(actor, allUsers)
    };
  }

  if (rawRoute === '/api/users' && (method === 'POST' || method === 'PUT')) {
    if (!canManageUsers_(actor)) {
      throw makeHttpError_(403, 'غير مصرح لك بإدارة المستخدمين.');
    }
    return upsertUserRecord_(payload, actor.role);
  }

  var deleteUserMatch = rawRoute.match(/^\/api\/users\/([^/]+)$/);
  if (deleteUserMatch && method === 'DELETE') {
    if (!canManageUsers_(actor)) {
      throw makeHttpError_(403, 'غير مصرح لك بحذف المستخدمين.');
    }
    var targetUser = safeDecodeUri_(params.username || deleteUserMatch[1]);
    return deleteUserRecord_(targetUser, actor.role);
  }

  // 5. وحدات الأقسام الخارجية (شيت إدارة التطوع الخارجي)
  if (rawRoute === '/api/departments/modules' && method === 'GET') {
    if (!canViewExternalModules_(actor)) {
      throw makeHttpError_(403, 'غير مصرح لك بعرض شيت إدارة التطوع الخارجي.');
    }
    return { ok: true, modules: listDepartmentModules_() };
  }

  var extModMatch = rawRoute.match(/^\/api\/departments\/modules\/([^/]+)$/);
  if (extModMatch && method === 'GET') {
    if (!canViewExternalModules_(actor)) {
      throw makeHttpError_(403, 'غير مصرح لك بعرض شيت إدارة التطوع الخارجي.');
    }
    var modId = safeDecodeUri_(params.moduleId || extModMatch[1] || 'main_volunteering');
    var extData = readDepartmentModuleSheet_(modId);
    var filteredExt = filterRowsForUser_(actor, extData.rows, extData.headers);
    return {
      ok: true,
      module: extData.module,
      headers: extData.headers,
      rows: filteredExt,
      syncedAt: new Date().toISOString()
    };
  }

  throw makeHttpError_(404, 'المسار غير مدعوم: ' + rawRoute);
}

function doGet(e) {
  return jsonResponse_({
    ok: true,
    service: 'Elislah Volunteer Management GAS Backend',
    timestamp: new Date().toISOString()
  });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var req = JSON.parse(raw);

    if (!req.secret || req.secret !== getApiSecret_()) {
      return jsonResponse_({ ok: false, status: 401, error: 'Unauthorized: invalid API secret' });
    }

    var action = req.action;
    var hasDirectRoute =
      Boolean(req.route) ||
      (typeof action === 'string' && action.indexOf('/') === 0) ||
      action === 'login' ||
      action === 'logout' ||
      action === 'me' ||
      action === 'changeOwnerPassword' ||
      action === 'transferToDepartment';

    if (hasDirectRoute) {
      return jsonResponse_(dispatchDirectRoute_(req, lock));
    }

    var payload = req.payload || {};

    // التوافق الكامل مع طلبات خادم Node.js التقليدية عبر action/payload
    var writeActions = [
      'updateRow',
      'singleTransfer',
      'batchTransferForm',
      'batchTransferStatus',
      'transferAccepted',
      'transferSingleAccepted',
      'upsertUser',
      'deleteUser'
    ];
    if (writeActions.indexOf(action) !== -1) {
      lock.waitLock(25000);
    }

    var result;
    switch (action) {
      case 'ping':
        result = { ok: true, primaryId: CONFIG.PRIMARY_SPREADSHEET_ID, externalId: CONFIG.EXTERNAL_SPREADSHEET_ID };
        break;

      case 'authenticate':
        result = authenticateUser_(payload.username, payload.password);
        break;

      case 'listUsers':
        result = { ok: true, users: listAllUsersInternal_() };
        break;

      case 'upsertUser':
        result = upsertUserRecord_(payload.user, payload.actorRole);
        break;

      case 'deleteUser':
        result = deleteUserRecord_(payload.username, payload.actorRole);
        break;

      case 'getSheet':
        var ss = getPrimarySpreadsheet_();
        var data = readSheetData_(ss, payload.sheetName);
        result = { ok: true, sheetName: payload.sheetName, headers: data.headers, rows: data.rows };
        break;

      case 'updateRow':
        var updatesObj = payload.updates || {};
        var updateKeys = Object.keys(updatesObj);
        for (var uk = 0; uk < updateKeys.length; uk++) {
          var normUk = normalizeArabic_(updateKeys[uk]);
          if (
            normUk === normalizeArabic_('ارسال الى أدارة التطوع') ||
            normUk === normalizeArabic_('ارسال الى ادارة التطوع')
          ) {
            assertUserPermission_(payload.actorUsername, 'exportToDept');
            break;
          }
        }
        var ssUp = getPrimarySpreadsheet_();
        var sheetData = readSheetData_(ssUp, payload.sheetName);
        updateRowFields_(sheetData.sheet, sheetData.headers, Number(payload.rowIndex), updatesObj);
        result = { ok: true, rowIndex: Number(payload.rowIndex) };
        break;

      case 'singleTransfer':
        assertUserPermission_(payload.actorUsername, 'editDecision');
        result = singleTransferRow_(payload.sheetName, Number(payload.rowIndex));
        break;

      case 'batchTransferForm':
        result = batchTransferVolunteers_();
        break;

      case 'batchTransferStatus':
        result = batchTransferStatusSheets_();
        break;

      case 'transferAccepted':
        assertUserPermission_(payload.actorUsername, 'exportToDept');
        result = transferAcceptedVolunteers_();
        break;

      case 'transferSingleAccepted':
        assertUserPermission_(payload.actorUsername, 'exportToDept');
        result = transferSingleAcceptedVolunteer_(Number(payload.rowIndex));
        break;

      case 'listExternalModules':
        result = { ok: true, modules: listDepartmentModules_() };
        break;

      case 'getExternalSheet':
        result = readDepartmentModuleSheet_(payload.moduleId || 'main_volunteering');
        result.ok = true;
        break;

      default:
        result = { ok: false, error: 'Unknown action: ' + action };
    }

    return jsonResponse_(result);
  } catch (err) {
    return jsonResponse_({
      ok: false,
      status: err && err.statusCode ? err.statusCode : 500,
      error: err && err.message ? err.message : String(err)
    });
  } finally {
    if (lock.hasLock()) {
      lock.releaseLock();
    }
  }
}
