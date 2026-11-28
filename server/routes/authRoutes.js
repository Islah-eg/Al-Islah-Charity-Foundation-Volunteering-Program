import express from 'express';
import {
  clearSessionCookie,
  createSessionToken,
  invalidateUserCache,
  requireAuth
} from '../middleware/auth.js';
import { syncEngine } from '../services/syncEngine.js';
import { isOwner } from '../utils/permissions.js';

const router = express.Router();

router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    invalidateUserCache();
    const result = await syncEngine.authenticate(username, password);
    if (!result.ok) {
      return res.status(401).json({ ok: false, error: result.message });
    }
    const token = createSessionToken(result.user);
    // عدم حفظ كوكيز مشتركة بين التبويبات لضمان عزل الجلسات لكل تبويب
    clearSessionCookie(res);
    res.json({
      ok: true,
      token,
      user: result.user,
      connection: syncEngine.getConnectionInfo()
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message || 'فشل تسجيل الدخول.' });
  }
});

router.post('/logout', (req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

router.get('/me', (req, res, next) => {
  invalidateUserCache();
  next();
}, requireAuth, (req, res) => {
  res.json({
    ok: true,
    user: req.user,
    connection: syncEngine.getConnectionInfo()
  });
});

router.post('/change-owner-password', requireAuth, async (req, res) => {
  try {
    if (!isOwner(req.user)) {
      return res.status(403).json({ ok: false, error: 'هذه الصلاحية متاحة لمالك النظام الأساسي فقط.' });
    }
    const { newPassword } = req.body || {};
    if (!newPassword || String(newPassword).trim().length < 4) {
      return res.status(400).json({ ok: false, error: 'كلمة المرور يجب أن لا تقل عن 4 أحرف.' });
    }

    await syncEngine.upsertUser(
      {
        name: req.user.name,
        username: req.user.username,
        password: String(newPassword).trim(),
        role: 'مالك النظام',
        department: 'الكل',
        permissions: req.user.permissions,
        status: 'نشط'
      },
      req.user.role
    );
    invalidateUserCache();
    res.json({ ok: true, message: 'تم تحديث كلمة مرور مالك النظام وحفظها في الشيت بنجاح.' });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

export default router;
