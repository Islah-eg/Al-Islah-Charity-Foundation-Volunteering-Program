import { CONFIG } from '../../config.js';

async function callGas(action, payload = {}) {
  if (!CONFIG.GAS_WEBAPP_URL) {
    throw new Error('لم يتم ضبط رابط Google Apps Script Web App في إعدادات الخادم.');
  }

  const res = await fetch(CONFIG.GAS_WEBAPP_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    redirect: 'follow',
    body: JSON.stringify({
      secret: CONFIG.GAS_API_SECRET,
      action,
      payload
    })
  });

  const text = await res.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('استجابة غير صالحة من خادم Google Apps Script. تأكد من نشر Web App بصلاحية "Anyone".');
  }

  if (!parsed.ok) {
    throw new Error(parsed.error || parsed.message || 'فشل تنفيذ العملية عبر Google Apps Script.');
  }
  return parsed;
}

export const gasAdapter = {
  mode: 'gas',

  async ping() {
    return callGas('ping');
  },

  async authenticate(username, password) {
    try {
      return await callGas('authenticate', { username, password });
    } catch (err) {
      return { ok: false, message: err.message };
    }
  },

  async listUsers() {
    const res = await callGas('listUsers');
    return res.users || [];
  },

  async upsertUser(user, actorRole) {
    return callGas('upsertUser', { user, actorRole });
  },

  async deleteUser(username, actorRole) {
    return callGas('deleteUser', { username, actorRole });
  },

  async getSheet(sheetName) {
    const res = await callGas('getSheet', { sheetName });
    return { sheetName: res.sheetName, headers: res.headers || [], rows: res.rows || [] };
  },

  async updateRow(sheetName, rowIndex, updates, actor) {
    return callGas('updateRow', {
      sheetName,
      rowIndex,
      updates,
      actorUsername: actor?.username || ''
    });
  },

  async singleTransfer(sheetName, rowIndex, actor) {
    return callGas('singleTransfer', {
      sheetName,
      rowIndex,
      actorUsername: actor?.username || ''
    });
  },

  async batchTransferForm() {
    return callGas('batchTransferForm');
  },

  async batchTransferStatus() {
    return callGas('batchTransferStatus');
  },

  async transferAccepted(actor) {
    return callGas('transferAccepted', {
      actorUsername: actor?.username || ''
    });
  },

  async transferSingleAccepted(rowIndex, actor) {
    return callGas('transferSingleAccepted', {
      rowIndex,
      actorUsername: actor?.username || ''
    });
  },

  async listExternalModules() {
    const res = await callGas('listExternalModules');
    return res.modules || [];
  },

  async getExternalSheet(moduleId) {
    const res = await callGas('getExternalSheet', { moduleId });
    return { module: res.module, headers: res.headers || [], rows: res.rows || [] };
  }
};
