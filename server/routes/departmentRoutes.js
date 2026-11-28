import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import { syncEngine } from '../services/syncEngine.js';
import { canAccessSheet, canExportToDept, filterRowsForUser, isOwner, isVolunteerManager } from '../utils/permissions.js';
import { CONFIG } from '../config.js';

const router = express.Router();

router.use(requireAuth);

function canViewExternalModules(user) {
  return (
    isOwner(user) ||
    isVolunteerManager(user) ||
    canExportToDept(user) ||
    canAccessSheet(user, CONFIG.SHEETS.ARCHIVE)
  );
}

router.get('/modules', async (req, res) => {
  try {
    if (!canViewExternalModules(req.user)) {
      return res.status(403).json({ ok: false, error: 'غير مصرح لك بعرض شيت إدارة التطوع الخارجي.' });
    }
    const modules = await syncEngine.listExternalModules();
    res.json({ ok: true, modules });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

router.get('/modules/:moduleId', async (req, res) => {
  try {
    if (!canViewExternalModules(req.user)) {
      return res.status(403).json({ ok: false, error: 'غير مصرح لك بعرض شيت إدارة التطوع الخارجي.' });
    }
    const data = await syncEngine.getExternalSheet(req.params.moduleId);
    const filteredRows = filterRowsForUser(req.user, data.rows, data.headers);
    res.json({
      ok: true,
      module: data.module,
      headers: data.headers,
      rows: filteredRows,
      syncedAt: new Date().toISOString()
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

export default router;
