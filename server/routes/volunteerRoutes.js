import express from 'express';
import { CONFIG } from '../config.js';
import { requireAuth } from '../middleware/auth.js';
import { syncEngine } from '../services/syncEngine.js';
import {
  assertRowAccessForUser,
  canAccessSheet,
  canBatchTransfer,
  canEditDecision,
  canExportToDept,
  filterRowsForUser,
  sanitizeUpdatesForUser
} from '../utils/permissions.js';

const router = express.Router();

router.use(requireAuth);

router.get('/sheets/:sheetName', async (req, res) => {
  try {
    const sheetName = decodeURIComponent(req.params.sheetName);
    if (!CONFIG.OPERATIONAL_SHEETS.includes(sheetName)) {
      return res.status(400).json({ ok: false, error: 'اسم الصفحة غير صالح.' });
    }
    if (!canAccessSheet(req.user, sheetName)) {
      return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية عرض هذه الصفحة.' });
    }

    const data = await syncEngine.getSheet(sheetName);
    const filteredRows = filterRowsForUser(req.user, data.rows, data.headers);
    res.json({
      ok: true,
      sheetName,
      headers: data.headers,
      rows: filteredRows,
      totalBeforeFilter: data.rows.length,
      syncedAt: new Date().toISOString()
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

router.patch('/sheets/:sheetName/rows/:rowIndex', async (req, res) => {
  try {
    const sheetName = decodeURIComponent(req.params.sheetName);
    const rowIndex = Number(req.params.rowIndex);
    if (!CONFIG.OPERATIONAL_SHEETS.includes(sheetName)) {
      return res.status(400).json({ ok: false, error: 'اسم الصفحة غير صالح.' });
    }
    if (!canAccessSheet(req.user, sheetName)) {
      return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية تعديل هذه الصفحة.' });
    }

    const current = await syncEngine.getSheet(sheetName);
    const targetRow = current.rows.find((r) => r.rowIndex === rowIndex);
    if (!targetRow) {
      return res.status(404).json({ ok: false, error: 'الصف غير موجود، يرجى تحديث البيانات.' });
    }
    assertRowAccessForUser(req.user, targetRow.data, current.headers);

    const safeUpdates = sanitizeUpdatesForUser(req.user, req.body?.updates || {});
    if (Object.keys(safeUpdates).length === 0) {
      return res.status(403).json({
        ok: false,
        error: 'لا توجد حقول مصرح لك بتعديلها في هذا الطلب.'
      });
    }

    const result = await syncEngine.updateRow(sheetName, rowIndex, safeUpdates, req.user);
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(err.statusCode || 500).json({ ok: false, error: err.message });
  }
});

router.post('/sheets/:sheetName/rows/:rowIndex/transfer', async (req, res) => {
  try {
    const sheetName = decodeURIComponent(req.params.sheetName);
    const rowIndex = Number(req.params.rowIndex);
    if (!canAccessSheet(req.user, sheetName) || !canEditDecision(req.user)) {
      return res.status(403).json({
        ok: false,
        error: 'ليس لديك صلاحية تعديل القرار وتنفيذ النقل الفردي.'
      });
    }

    const current = await syncEngine.getSheet(sheetName);
    const targetRow = current.rows.find((r) => r.rowIndex === rowIndex);
    if (!targetRow) {
      return res.status(404).json({ ok: false, error: 'الصف غير موجود، يرجى التحديث.' });
    }
    assertRowAccessForUser(req.user, targetRow.data, current.headers);

    const result = await syncEngine.singleTransfer(sheetName, rowIndex, req.user);
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 400).json({ ok: false, error: err.message });
  }
});

router.post('/batch-transfer/form', async (req, res) => {
  try {
    if (!canAccessSheet(req.user, CONFIG.SHEETS.FORM) || !canBatchTransfer(req.user)) {
      return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية تنفيذ النقل الجماعي.' });
    }
    const result = await syncEngine.batchTransferForm();
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/batch-transfer/status', async (req, res) => {
  try {
    if (!canBatchTransfer(req.user)) {
      return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية تنفيذ النقل الجماعي.' });
    }
    const result = await syncEngine.batchTransferStatus();
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/transfer-accepted', async (req, res) => {
  try {
    if (!canAccessSheet(req.user, CONFIG.SHEETS.ACCEPTED) || !canExportToDept(req.user)) {
      return res.status(403).json({
        ok: false,
        error: 'ليس لديك صلاحية الترحيل لشيت إدارة التطوع.'
      });
    }
    const result = await syncEngine.transferAccepted(req.user);
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/sheets/:sheetName/rows/:rowIndex/transfer-to-department', async (req, res) => {
  try {
    const sheetName = decodeURIComponent(req.params.sheetName);
    const rowIndex = Number(req.params.rowIndex);
    if (sheetName !== CONFIG.SHEETS.ACCEPTED) {
      return res.status(400).json({
        ok: false,
        error: 'النقل إلى إدارة التطوع متاح للمتطوعين في صفحة "قبول" فقط.'
      });
    }
    if (!canAccessSheet(req.user, CONFIG.SHEETS.ACCEPTED) || !canExportToDept(req.user)) {
      return res.status(403).json({
        ok: false,
        error: 'ليس لديك صلاحية الترحيل للإدارة.'
      });
    }

    const current = await syncEngine.getSheet(CONFIG.SHEETS.ACCEPTED);
    const targetRow = current.rows.find((r) => r.rowIndex === rowIndex);
    if (!targetRow) {
      return res.status(404).json({ ok: false, error: 'السجل غير موجود في صفحة "قبول"، يرجى التحديث.' });
    }
    assertRowAccessForUser(req.user, targetRow.data, current.headers);

    const result = await syncEngine.transferSingleAccepted(rowIndex, req.user);
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 400).json({ ok: false, error: err.message });
  }
});

export default router;
