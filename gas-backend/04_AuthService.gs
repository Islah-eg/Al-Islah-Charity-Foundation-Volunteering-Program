/**
 * 04_AuthService.gs
 * إدارة المصادقة وقاعدة بيانات المستخدمين والصلاحيات في Google Sheets
 */

function getPermVal_(rowObj, headers, names) {
  for (var i = 0; i < names.length; i++) {
    var matched = headers ? findMatchingHeader_(headers, names[i]) : null;
    if (matched && rowObj.hasOwnProperty(matched)) {
      return rowObj[matched];
    }
    if (rowObj.hasOwnProperty(names[i])) {
      return rowObj[names[i]];
    }
  }
  return '';
}

function parseUserRow_(rowObj, rowIndex, headers) {
  var role = String(getPermVal_(rowObj, headers, ['الدور الوظيفي']) || '').trim();
  var rawEditDecision = getPermVal_(rowObj, headers, [
    'صلاحية تعديل القرار والحالة',
    'صلاحية تعديل القرار والحالة والنقل (نقل / تم)',
    'صلاحية تعديل القرار والحالة والنقل'
  ]);
  var isCoord = normalizeArabic_(role) === normalizeArabic_('منسق التطوع');
  var editDecision =
    rawEditDecision === '' || rawEditDecision === null || rawEditDecision === undefined
      ? isCoord
      : toBool_(rawEditDecision);

  return {
    rowIndex: rowIndex,
    name: String(getPermVal_(rowObj, headers, ['الاسم']) || '').trim(),
    username: String(getPermVal_(rowObj, headers, ['اسم المستخدم']) || '').trim(),
    password: String(getPermVal_(rowObj, headers, ['كلمة المرور']) || '').trim(),
    role: role,
    department: String(getPermVal_(rowObj, headers, ['الإدارة المحددة', 'الادارة المحددة']) || '').trim(),
    permissions: {
      form: toBool_(getPermVal_(rowObj, headers, ['صلاحية استمارة تطوع'])),
      accepted: toBool_(getPermVal_(rowObj, headers, ['صلاحية قبول'])),
      rejected: toBool_(getPermVal_(rowObj, headers, ['صلاحية رفض'])),
      postponed: toBool_(getPermVal_(rowObj, headers, ['صلاحية تأجيل'])),
      archive: toBool_(getPermVal_(rowObj, headers, ['صلاحية سجل ادارة التطوع', 'صلاحية سجل إدارة التطوع'])),
      editDecision: editDecision,
      batchTransfer: toBool_(getPermVal_(rowObj, headers, ['صلاحية النقل الجماعي'])),
      exportToDept: toBool_(getPermVal_(rowObj, headers, ['صلاحية الترحيل للإدارة', 'صلاحية الترحيل للادارة']))
    },
    status: String(getPermVal_(rowObj, headers, ['حالة الحساب']) || 'نشط').trim()
  };
}

function listAllUsersInternal_() {
  ensurePermissionsSheet_();
  var ss = getPrimarySpreadsheet_();
  var data = readSheetData_(ss, CONFIG.SHEETS.PERMISSIONS);
  return data.rows.map(function (r) {
    return parseUserRow_(r.data, r.rowIndex, data.headers);
  });
}

function assertUserPermission_(actorUsername, permKey) {
  if (!actorUsername) return;
  var users = listAllUsersInternal_();
  var actor = null;
  for (var i = 0; i < users.length; i++) {
    if (users[i].username.toLowerCase() === String(actorUsername).trim().toLowerCase()) {
      actor = users[i];
      break;
    }
  }
  if (!actor) {
    if (String(actorUsername).trim().toLowerCase() === CONFIG.DEFAULT_OWNER.username) return;
    throw new Error('المستخدم غير موجود أو انتهت صلاحيته.');
  }
  if (normalizeArabic_(actor.role) === normalizeArabic_('مالك النظام')) return;
  if (!actor.permissions || !actor.permissions[permKey]) {
    throw new Error('ليس لديك الصلاحية المطلوبة لتنفيذ هذا الإجراء.');
  }
}

function authenticateUser_(username, password) {
  var u = String(username || '').trim();
  var p = String(password || '').trim();
  if (!u || !p) {
    return { ok: false, message: 'يرجى إدخال اسم المستخدم وكلمة المرور.' };
  }

  var users = listAllUsersInternal_();
  var found = null;
  for (var i = 0; i < users.length; i++) {
    if (users[i].username.toLowerCase() === u.toLowerCase()) {
      found = users[i];
      break;
    }
  }

  // احتياطي في حال حذف صف المالك عن طريق الخطأ ولم يوجد أي مالك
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

  var normStatus = normalizeArabic_(found.status);
  if (normStatus === 'معطل' || normStatus === 'موقوف' || normStatus === 'false') {
    return { ok: false, message: 'هذا الحساب معطل حالياً. يرجى مراجعة مدير النظام.' };
  }

  // المالك يمتلك صلاحيات مطلقة دائماً
  if (normalizeArabic_(found.role) === normalizeArabic_('مالك النظام')) {
    found.permissions = {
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

  return {
    ok: true,
    user: {
      name: found.name,
      username: found.username,
      role: found.role,
      department: found.department,
      permissions: found.permissions,
      status: found.status
    }
  };
}

function upsertUserRecord_(payload, actorRole) {
  var sheet = ensurePermissionsSheet_();
  var ss = getPrimarySpreadsheet_();
  var data = readSheetData_(ss, CONFIG.SHEETS.PERMISSIONS);
  var targetUsername = String(payload.username || '').trim();
  if (!targetUsername) throw new Error('اسم المستخدم مطلوب.');

  var role = String(payload.role || '').trim();
  var normActorRole = normalizeArabic_(actorRole);
  var normTargetRole = normalizeArabic_(role);

  // مسؤول التطوع يدير منسق التطوع ومسؤول الإدارة فقط
  if (normActorRole === normalizeArabic_('مسؤول التطوع')) {
    if (
      normTargetRole !== normalizeArabic_('منسق التطوع') &&
      normTargetRole !== normalizeArabic_('مسؤول إدارة')
    ) {
      throw new Error('صلاحيتك تتيح إدارة حسابات منسق التطوع ومسؤول الإدارة فقط.');
    }
  }

  var existing = null;
  for (var i = 0; i < data.rows.length; i++) {
    var rowUser = String(data.rows[i].data['اسم المستخدم'] || '').trim();
    if (rowUser.toLowerCase() === targetUsername.toLowerCase()) {
      existing = data.rows[i];
      break;
    }
  }

  var perms = payload.permissions || {};
  var rowObj = {
    'الاسم': String(payload.name || '').trim(),
    'اسم المستخدم': targetUsername,
    'كلمة المرور': String(payload.password || (existing ? existing.data['كلمة المرور'] : '')).trim(),
    'الدور الوظيفي': role,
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

  if (!rowObj['كلمة المرور']) {
    throw new Error('كلمة المرور مطلوبة للمستخدم الجديد.');
  }

  if (existing) {
    if (
      normActorRole === normalizeArabic_('مسؤول التطوع') &&
      normalizeArabic_(existing.data['الدور الوظيفي']) !== normalizeArabic_('منسق التطوع') &&
      normalizeArabic_(existing.data['الدور الوظيفي']) !== normalizeArabic_('مسؤول إدارة')
    ) {
      throw new Error('لا يمكنك تعديل هذا الحساب.');
    }
    updateRowFields_(sheet, data.headers, existing.rowIndex, rowObj);
    return { ok: true, action: 'updated', username: targetUsername };
  } else {
    appendMappedRow_(sheet, data.headers, rowObj, CONFIG.PERMISSION_HEADERS);
    return { ok: true, action: 'created', username: targetUsername };
  }
}

function deleteUserRecord_(targetUsername, actorRole) {
  var sheet = ensurePermissionsSheet_();
  var ss = getPrimarySpreadsheet_();
  var data = readSheetData_(ss, CONFIG.SHEETS.PERMISSIONS);
  var normActorRole = normalizeArabic_(actorRole);

  for (var i = 0; i < data.rows.length; i++) {
    var row = data.rows[i];
    if (String(row.data['اسم المستخدم'] || '').trim().toLowerCase() === String(targetUsername || '').trim().toLowerCase()) {
      var targetRole = normalizeArabic_(row.data['الدور الوظيفي']);
      if (targetRole === normalizeArabic_('مالك النظام')) {
        throw new Error('لا يمكن حذف حساب مالك النظام الأساسي.');
      }
      if (
        normActorRole === normalizeArabic_('مسؤول التطوع') &&
        targetRole !== normalizeArabic_('منسق التطوع') &&
        targetRole !== normalizeArabic_('مسؤول إدارة')
      ) {
        throw new Error('صلاحيتك لا تسمح بحذف هذا المستخدم.');
      }
      sheet.deleteRow(row.rowIndex);
      return { ok: true, deleted: targetUsername };
    }
  }
  throw new Error('المستخدم غير موجود.');
}
