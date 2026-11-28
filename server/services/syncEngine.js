import { CONFIG } from '../config.js';
import { gasAdapter } from './adapters/gasAdapter.js';
import { googleSheetsAdapter } from './adapters/googleSheetsAdapter.js';
import { localAdapter } from './adapters/localAdapter.js';
import { getRegisteredDepartmentModules } from './departmentRegistry.js';

function getAdapter() {
  if (CONFIG.SYNC_MODE === 'gas') return gasAdapter;
  if (CONFIG.SYNC_MODE === 'sheets_api') return googleSheetsAdapter;
  return localAdapter;
}

export const syncEngine = {
  getConnectionInfo() {
    const mode = getAdapter().mode;
    return {
      mode,
      label:
        mode === 'gas'
          ? 'متصل لحظياً عبر Google Apps Script'
          : mode === 'sheets_api'
            ? 'متصل لحظياً عبر Google Sheets API'
            : 'وضع التشغيل المحلي التجريبي (جاهز للربط)',
      twoWaySync: mode !== 'local'
    };
  },

  authenticate(username, password) {
    return getAdapter().authenticate(username, password);
  },

  listUsers() {
    return getAdapter().listUsers();
  },

  upsertUser(user, actorRole) {
    return getAdapter().upsertUser(user, actorRole);
  },

  deleteUser(username, actorRole) {
    return getAdapter().deleteUser(username, actorRole);
  },

  getSheet(sheetName) {
    return getAdapter().getSheet(sheetName);
  },

  updateRow(sheetName, rowIndex, updates, actor) {
    return getAdapter().updateRow(sheetName, rowIndex, updates, actor);
  },

  singleTransfer(sheetName, rowIndex, actor) {
    return getAdapter().singleTransfer(sheetName, rowIndex, actor);
  },

  batchTransferForm() {
    return getAdapter().batchTransferForm();
  },

  batchTransferStatus() {
    return getAdapter().batchTransferStatus();
  },

  transferAccepted(actor) {
    return getAdapter().transferAccepted(actor);
  },

  transferSingleAccepted(rowIndex, actor) {
    return getAdapter().transferSingleAccepted(rowIndex, actor);
  },

  async listExternalModules() {
    const registered = getRegisteredDepartmentModules();
    return registered;
  },

  getExternalSheet(moduleId) {
    return getAdapter().getExternalSheet(moduleId);
  }
};
