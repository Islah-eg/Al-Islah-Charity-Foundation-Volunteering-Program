import express from 'express';
import { invalidateUserCache, requireAuth } from '../middleware/auth.js';
import { syncEngine } from '../services/syncEngine.js';
import { normalizeArabic } from '../utils/formatters.js';
import { canManageUsers, isOwner, isVolunteerManager } from '../utils/permissions.js';

const router = express.Router();

router.use(requireAuth);

router.get('/', async (req, res) => {
  try {
    if (!canManageUsers(req.user)) {
      return res.status(403).json({ ok: false, error: 'غير مصرح لك بعرض إدارة المستخدمين.' });
    }

    const allUsers = await syncEngine.listUsers();
    const actorIsOwner = isOwner(req.user);
    const actorIsVolMgr = isVolunteerManager(req.user);
    const actorUsername = String(req.user.username || '').trim().toLowerCase();

    const result = [];

    for (const u of allUsers) {
      const targetRoleNorm = normalizeArabic(u.role);
      const targetIsOwner = targetRoleNorm === normalizeArabic('مالك النظام');
      const targetIsVolMgr = targetRoleNorm === normalizeArabic('مسؤول التطوع');
      const isSelf = String(u.username || '').trim().toLowerCase() === actorUsername;

      if (actorIsOwner) {
        result.push({
          ...u,
          passwordMasked: false,
          isSelf,
          canEdit: true,
          canDelete: !targetIsOwner
        });
        continue;
      }

      if (actorIsVolMgr) {
        // أ) إخفاء حساب مالك النظام تماماً عن مسؤول التطوع
        if (targetIsOwner) continue;

        // ج) إذا كان الحساب يحمل رتبة "مسؤول التطوع"
        if (targetIsVolMgr) {
          if (isSelf) {
            // يرى حسابه الشخصي وكلمة مروره فقط
            result.push({
              ...u,
              passwordMasked: false,
              isSelf: true,
              canEdit: false,
              canDelete: false
            });
          } else {
            // حساب زميله من نفس الرتبة: كلمة مرور مخفية ومشفرة ولا يُسمح بعرضها أو تعديله أو حذفه
            result.push({
              ...u,
              password: '••••••••',
              passwordMasked: true,
              isSelf: false,
              canEdit: false,
              canDelete: false
            });
          }
          continue;
        }

        // ب) باقي المستخدمين (منسق التطوع ومسؤول الإدارة): يرى بياناتهم وكلمات مرورهم بشكل طبيعي
        result.push({
          ...u,
          passwordMasked: false,
          isSelf: false,
          canEdit: true,
          canDelete: true
        });
      }
    }

    res.json({ ok: true, users: result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    if (!canManageUsers(req.user)) {
      return res.status(403).json({ ok: false, error: 'غير مصرح لك بإدارة المستخدمين.' });
    }
    const payload = req.body || {};
    const result = await syncEngine.upsertUser(payload, req.user.role);
    invalidateUserCache();
    res.json(result);
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

router.delete('/:username', async (req, res) => {
  try {
    if (!canManageUsers(req.user)) {
      return res.status(403).json({ ok: false, error: 'غير مصرح لك بحذف المستخدمين.' });
    }
    const targetUsername = decodeURIComponent(req.params.username);
    const result = await syncEngine.deleteUser(targetUsername, req.user.role);
    invalidateUserCache();
    res.json(result);
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

export default router;
