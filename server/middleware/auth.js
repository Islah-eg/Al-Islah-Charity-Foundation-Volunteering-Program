import crypto from 'node:crypto';
import { CONFIG } from '../config.js';
import { syncEngine } from '../services/syncEngine.js';
import { normalizeArabic } from '../utils/formatters.js';

const USER_CACHE_TTL_MS = 15 * 1000;
let usersCache = { data: null, expiresAt: 0 };

export function invalidateUserCache() {
  usersCache = { data: null, expiresAt: 0 };
}

async function getCachedUsers() {
  const now = Date.now();
  if (usersCache.data && now < usersCache.expiresAt) {
    return usersCache.data;
  }
  const list = await syncEngine.listUsers();
  usersCache = { data: list, expiresAt: now + USER_CACHE_TTL_MS };
  return list;
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    cookies[key] = val;
  }
  return cookies;
}

function signPayload(payloadB64) {
  return crypto
    .createHmac('sha256', CONFIG.SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
}

export function createSessionToken(user) {
  const payload = {
    username: user.username,
    role: user.role,
    exp: Date.now() + CONFIG.SESSION_TTL_MS
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payloadB64, sig] = token.split('.');
  if (!payloadB64 || !sig) return null;

  const expectedSig = signPayload(payloadB64);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function setSessionCookie(res, token) {
  res.cookie(CONFIG.SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: CONFIG.SESSION_TTL_MS
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(CONFIG.SESSION_COOKIE_NAME, { path: '/' });
}

function extractBearerToken(req) {
  const authHeader = req.headers.authorization || req.headers.Authorization || '';
  if (typeof authHeader !== 'string') return '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

export async function requireAuth(req, res, next) {
  try {
    const token = extractBearerToken(req);
    const session = verifySessionToken(token);
    if (!session) {
      return res.status(401).json({ ok: false, error: 'يجب تسجيل الدخول أولاً.' });
    }

    const users = await getCachedUsers();
    let userRecord = users.find(
      (u) => u.username.toLowerCase() === String(session.username).toLowerCase()
    );

    if (!userRecord && String(session.username).toLowerCase() === CONFIG.DEFAULT_OWNER.username) {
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
      clearSessionCookie(res);
      return res.status(401).json({ ok: false, error: 'انتهت الجلسة أو تم حذف الحساب.' });
    }

    const normStatus = normalizeArabic(userRecord.status);
    if (normStatus === 'معطل' || normStatus === 'موقوف' || normStatus === 'false') {
      clearSessionCookie(res);
      return res.status(403).json({ ok: false, error: 'تم تعطيل هذا الحساب.' });
    }

    const { password: _pw, ...safeUser } = userRecord;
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

    req.user = safeUser;
    next();
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message || 'خطأ في التحقق من الجلسة.' });
  }
}
