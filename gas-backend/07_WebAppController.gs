/**
 * 07_WebAppController.gs
 * نقطة الاتصال الآمنة لطبقة الـ Backend (doPost / doGet) بصلاحيات المالك
 */

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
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
      return jsonResponse_({ ok: false, error: 'Unauthorized: invalid API secret' });
    }

    var action = req.action;
    var payload = req.payload || {};

    // العمليات التعديلية تستخدم قفل التزامن لمنع تداخل الصفوف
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
      error: err && err.message ? err.message : String(err)
    });
  } finally {
    if (lock.hasLock()) {
      lock.releaseLock();
    }
  }
}
