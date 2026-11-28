import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';

// ضمان تشغيل الاختبارات في الوضع المحلي المعزول دون المساس بملف .env أو الشيتات الحقيقية
process.env.SYNC_MODE = 'local';

const { ROOT_DIR } = await import('../server/config.js');
const { createApp } = await import('../server/app.js');
const { formatCleanDate, formatCleanTime } = await import('../server/utils/formatters.js');

const DB_PATH = path.join(ROOT_DIR, 'server', 'data', 'sandbox-db.json');

function startTestServer() {
  const app = createApp();
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function reqJson(baseUrl, pathname, options = {}, token = '') {
  const res = await fetch(`${baseUrl}${pathname}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });
  const setCookie = res.headers.get('set-cookie') || '';
  const data = await res.json();
  return { status: res.status, data, setCookie };
}

test('تنسيق الوقت والتاريخ: إزالة سنة 1899 وتنسيق yyyy/MM/dd', () => {
  assert.equal(formatCleanTime('1899-12-30T14:30:00'), '02:30 م');
  assert.equal(formatCleanTime('14:00'), '02:00 م');
  assert.equal(formatCleanTime('09:15 ص'), '09:15 ص');
  assert.equal(formatCleanDate('2026-11-25'), '2026/11/25');
  assert.equal(formatCleanDate('25/11/2026'), '2026/11/25');
  assert.equal(formatCleanDate(new Date(1899, 11, 30, 14, 0, 0)), '');
});

test('اختبار المنظومة الكامل: المصادقة، عزل التبويبات، الصلاحيات، النقل الفردي والجماعي، والترحيل بتوليد الأكواد', async () => {
  if (fs.existsSync(DB_PATH)) {
    fs.unlinkSync(DB_PATH);
  }

  const { server, baseUrl } = await startTestServer();
  try {
    // 1. منع الوصول قبل تسجيل الدخول
    const unauth = await reqJson(baseUrl, '/api/volunteers/sheets/' + encodeURIComponent('استمارة تطوع'));
    assert.equal(unauth.status, 401);

    // 2. تسجيل الدخول بحساب المالك الافتراضي ayman / a2322
    const loginOwner = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: 'ayman', password: 'a2322' })
    });
    assert.equal(loginOwner.status, 200);
    assert.equal(loginOwner.data.ok, true);
    assert.ok(loginOwner.data.token);
    assert.equal(loginOwner.data.user.role, 'مالك النظام');
    // التحقق من عدم تعيين كوكي جلسة مشترك لضمان عزل كل تبويب
    assert.equal(loginOwner.setCookie.includes('elislah_session=ey'), false);
    // التأكد من عدم تسريب أي رابط أو معرف شيت في استجابة الدخول
    const serializedLogin = JSON.stringify(loginOwner.data);
    assert.equal(serializedLogin.includes('17V-G4ZKEZb3SnmeqYrD7KZn0mJ2ftNqI28sqyZLjhFk'), false);
    assert.equal(serializedLogin.includes('1LPAbUBP_IPgGlU8SOYR20-bsKlUV91QmcXGY37WsBWI'), false);

    const ownerCookie = loginOwner.data.token;

    // 3. إنشاء مستخدمين: مسؤول التطوع + منسق التطوع + مسؤول إدارة (الأبحاث)
    const createVolMgr = await reqJson(
      baseUrl,
      '/api/users',
      {
        method: 'POST',
        body: JSON.stringify({
          name: 'مدير التطوع',
          username: 'vol_mgr',
          password: '1234',
          role: 'مسؤول التطوع',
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
        })
      },
      ownerCookie
    );
    assert.equal(createVolMgr.status, 200);

    // تسجيل الدخول كمسؤول التطوع (تبويب مستقل)
    const loginVolMgr = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: 'vol_mgr', password: '1234' })
    });
    const volMgrCookie = loginVolMgr.data.token;

    // التحقق من عزل التبويبات: التبويب الأول ما زال مالكاً والثاني مسؤول تطوع وأي تبويب جديد بلا توكن مرفوض
    const meOwner = await reqJson(baseUrl, '/api/auth/me', {}, ownerCookie);
    const meVolMgr = await reqJson(baseUrl, '/api/auth/me', {}, volMgrCookie);
    const meNewTab = await reqJson(baseUrl, '/api/auth/me');
    assert.equal(meOwner.data.user.username, 'ayman');
    assert.equal(meVolMgr.data.user.username, 'vol_mgr');
    assert.equal(meNewTab.status, 401);

    // مسؤول التطوع يحاول تعديل حساب المالك -> يجب رفضه
    const tryEditOwner = await reqJson(
      baseUrl,
      '/api/users',
      {
        method: 'POST',
        body: JSON.stringify({
          name: 'اختراق',
          username: 'ayman',
          password: 'hack',
          role: 'مالك النظام',
          permissions: {},
          status: 'نشط'
        })
      },
      volMgrCookie
    );
    assert.equal(tryEditOwner.status, 400);

    // مسؤول التطوع ينشئ منسق تطوع بدون صلاحية تعديل القرار + مسؤول إدارة الأبحاث
    await reqJson(
      baseUrl,
      '/api/users',
      {
        method: 'POST',
        body: JSON.stringify({
          name: 'منسق أول',
          username: 'coord1',
          password: '1234',
          role: 'منسق التطوع',
          department: 'الكل',
          permissions: {
            form: true,
            accepted: false,
            rejected: false,
            postponed: false,
            archive: false,
            editDecision: false,
            batchTransfer: false,
            exportToDept: false
          },
          status: 'نشط'
        })
      },
      volMgrCookie
    );

    await reqJson(
      baseUrl,
      '/api/users',
      {
        method: 'POST',
        body: JSON.stringify({
          name: 'مسؤول الأبحاث',
          username: 'res_mgr',
          password: '1234',
          role: 'مسؤول إدارة',
          department: 'الأبحاث',
          permissions: {
            form: true,
            accepted: true,
            rejected: false,
            postponed: false,
            archive: true,
            editDecision: false,
            batchTransfer: false,
            exportToDept: false
          },
          status: 'نشط'
        })
      },
      volMgrCookie
    );

    // 3b. التحقق من قواعد رؤية المستخدمين وكلمات المرور (المالك مقابل مسؤول التطوع + زميل مسؤول تطوع)
    await reqJson(
      baseUrl,
      '/api/users',
      {
        method: 'POST',
        body: JSON.stringify({
          name: 'مدير تطوع زميل',
          username: 'vol_mgr2',
          password: '5678',
          role: 'مسؤول التطوع',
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
        })
      },
      ownerCookie
    );

    // المالك يرى الجميع بكلمات مرورهم الحقيقية
    const ownerUsersRes = await reqJson(baseUrl, '/api/users', {}, ownerCookie);
    assert.equal(ownerUsersRes.status, 200);
    const aymanForOwner = ownerUsersRes.data.users.find((u) => u.username === 'ayman');
    const volMgr2ForOwner = ownerUsersRes.data.users.find((u) => u.username === 'vol_mgr2');
    assert.equal(aymanForOwner.password, 'a2322');
    assert.equal(volMgr2ForOwner.password, '5678');
    assert.equal(volMgr2ForOwner.passwordMasked, false);

    // مسؤول التطوع: لا يرى المالك، يرى نفسه والمنسق/مسؤول الإدارة بكلماتهم، ويرى زميله مشفراً بدون تعديل أو حذف
    const volMgrUsersRes = await reqJson(baseUrl, '/api/users', {}, volMgrCookie);
    assert.equal(volMgrUsersRes.status, 200);
    assert.equal(volMgrUsersRes.data.users.find((u) => u.username === 'ayman'), undefined);
    const selfRow = volMgrUsersRes.data.users.find((u) => u.username === 'vol_mgr');
    const colleagueRow = volMgrUsersRes.data.users.find((u) => u.username === 'vol_mgr2');
    const coordRow = volMgrUsersRes.data.users.find((u) => u.username === 'coord1');
    assert.equal(selfRow.password, '1234');
    assert.equal(selfRow.passwordMasked, false);
    assert.equal(selfRow.isSelf, true);
    assert.equal(colleagueRow.password, '••••••••');
    assert.equal(colleagueRow.passwordMasked, true);
    assert.equal(colleagueRow.canEdit, false);
    assert.equal(colleagueRow.canDelete, false);
    assert.equal(coordRow.password, '1234');
    assert.equal(coordRow.canEdit, true);

    // محاولة حذف زميل مسؤول التطوع -> مرفوضة
    const tryDeleteColleague = await reqJson(
      baseUrl,
      '/api/users/vol_mgr2',
      { method: 'DELETE' },
      volMgrCookie
    );
    assert.equal(tryDeleteColleague.status, 400);

    // 4. التحقق من فلتر مسؤول الإدارة التلقائي
    const loginResMgr = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: 'res_mgr', password: '1234' })
    });
    const resMgrCookie = loginResMgr.data.token;
    const resForm = await reqJson(
      baseUrl,
      '/api/volunteers/sheets/' + encodeURIComponent('استمارة تطوع'),
      {},
      resMgrCookie
    );
    assert.equal(resForm.status, 200);
    assert.equal(resForm.data.rows.length, 1);
    assert.equal(resForm.data.rows[0].data['الادارة التابع لها'], 'الأبحاث');

    // منع مسؤول الإدارة من فتح صفحة رفض بدون صلاحية
    const forbiddenSheet = await reqJson(
      baseUrl,
      '/api/volunteers/sheets/' + encodeURIComponent('رفض'),
      {},
      resMgrCookie
    );
    assert.equal(forbiddenSheet.status, 403);

    // 5. التحقق من منسق التطوع: عند تعطيل editDecision تُحمى حقول القرار، وعند تفعيلها ينفذ الحفظ و(نقل / تم)
    const loginCoord = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: 'coord1', password: '1234' })
    });
    const coordCookie = loginCoord.data.token;
    const coordUpdate = await reqJson(
      baseUrl,
      '/api/volunteers/sheets/' + encodeURIComponent('استمارة تطوع') + '/rows/3',
      {
        method: 'PATCH',
        body: JSON.stringify({
          updates: {
            'الرد 1': 'تم الاتصال والتأكد',
            'الوقت من': '02:00 م',
            'الحالة': 'رفض' // يجب تجاهلها لعدم وجود صلاحية تعديل القرار
          }
        })
      },
      coordCookie
    );
    assert.equal(coordUpdate.status, 200);

    // إنشاء منسق تطوع بصلاحية تعديل القرار والنقل (الوضع الافتراضي للمنسق)
    await reqJson(
      baseUrl,
      '/api/users',
      {
        method: 'POST',
        body: JSON.stringify({
          name: 'منسق فعال',
          username: 'coord_active',
          password: '1234',
          role: 'منسق التطوع',
          department: 'الكل',
          permissions: {
            form: true,
            accepted: true,
            rejected: false,
            postponed: true,
            archive: false,
            editDecision: true,
            batchTransfer: false,
            exportToDept: false
          },
          status: 'نشط'
        })
      },
      volMgrCookie
    );
    const loginCoordActive = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: 'coord_active', password: '1234' })
    });
    const coordActiveToken = loginCoordActive.data.token;
    assert.equal(loginCoordActive.data.user.permissions.editDecision, true);
    assert.equal(loginCoordActive.data.user.permissions.exportToDept, false);
    const meCoordActive = await reqJson(baseUrl, '/api/auth/me', {}, coordActiveToken);
    assert.equal(meCoordActive.data.user.permissions.editDecision, true);
    assert.equal(meCoordActive.data.user.permissions.exportToDept, false);

    // منع منسق التطوع من الترحيل إلى إدارة التطوع (فردي أو جماعي) بدون صلاحية الترحيل للإدارة
    const coordBatchExportDenied = await reqJson(
      baseUrl,
      '/api/volunteers/transfer-accepted',
      { method: 'POST' },
      coordActiveToken
    );
    assert.equal(coordBatchExportDenied.status, 403);
    const coordSingleExportDenied = await reqJson(
      baseUrl,
      '/api/volunteers/sheets/' + encodeURIComponent('قبول') + '/rows/2/transfer-to-department',
      { method: 'POST' },
      coordActiveToken
    );
    assert.equal(coordSingleExportDenied.status, 403);

    // 6. النقل الفردي الفوري (نقل / تم) والحفظ
    const formBefore = await reqJson(
      baseUrl,
      '/api/volunteers/sheets/' + encodeURIComponent('استمارة تطوع'),
      {},
      ownerCookie
    );
    assert.equal(formBefore.data.rows.length, 3);
    // التحقق أن الحالة لم تتغير على الصف 3 بواسطة المنسق المقيد
    assert.equal(formBefore.data.rows[1].data['الحالة'], '');
    assert.equal(formBefore.data.rows[1].data['الوقت من'], '02:00 م');

    // النقل الجماعي من استمارة تطوع (يجب أن ينقل صفين مستوفيين للشروط الأربعة: أحمد إلى قبول، محمد إلى تأجيل)
    const batchForm = await reqJson(
      baseUrl,
      '/api/volunteers/batch-transfer/form',
      { method: 'POST' },
      ownerCookie
    );
    assert.equal(batchForm.status, 200);
    assert.equal(batchForm.data.totalMoved, 2);
    assert.equal(batchForm.data.breakdown['قبول'], 1);
    assert.equal(batchForm.data.breakdown['تأجيل'], 1);

    // منسق التطوع المفعّل يعدل سارة المتبقية وينفذ النقل الفردي (نقل / تم)
    const coordSaveRes = await reqJson(
      baseUrl,
      '/api/volunteers/sheets/' + encodeURIComponent('استمارة تطوع') + '/rows/2',
      {
        method: 'PATCH',
        body: JSON.stringify({
          updates: {
            'الحالة': 'قبول',
            'السبب': 'متميزة في الصيدلة',
            'تأكيد المقابلة': true,
            'تأكيد القرار': 'معتمد'
          }
        })
      },
      coordActiveToken
    );
    assert.equal(coordSaveRes.status, 200);
    const singleRes = await reqJson(
      baseUrl,
      '/api/volunteers/sheets/' + encodeURIComponent('استمارة تطوع') + '/rows/2/transfer',
      { method: 'POST' },
      coordActiveToken
    );
    assert.equal(singleRes.status, 200);
    assert.equal(singleRes.data.to, 'قبول');

    // منسق التطوع (بدون exportToDept) يُمنع من تعديل حقل التجهيز للنقل الجماعي 'ارسال الى أدارة التطوع'
    const coordFlagBlockedRes = await reqJson(
      baseUrl,
      '/api/volunteers/sheets/' + encodeURIComponent('قبول') + '/rows/4',
      {
        method: 'PATCH',
        body: JSON.stringify({
          updates: {
            'ارسال الى أدارة التطوع': 'نعم'
          }
        })
      },
      coordActiveToken
    );
    assert.equal(coordFlagBlockedRes.status, 403);

    // 7. الترحيل النهائي للمقبولين لشيت إدارة التطوع وتوليد الأكواد (يشترط 'ارسال الى أدارة التطوع')
    const exportRes = await reqJson(
      baseUrl,
      '/api/volunteers/transfer-accepted',
      { method: 'POST' },
      ownerCookie
    );
    assert.equal(exportRes.status, 200);
    // ياسمين (1.2) + عمر (12.1) فقط؛ أحمد وسارة يتخطاهما لعدم تأشير 'ارسال الى أدارة التطوع'
    assert.equal(exportRes.data.transferredCount, 2);
    assert.equal(exportRes.data.skippedCount, 2);
    const codes = exportRes.data.transferred.map((t) => t.code);
    assert.deepEqual(codes, ['1.2', '12.1']);

    // المالك يؤشّر حقل 'ارسال الى أدارة التطوع' ويضبط المحافظة لأحد المقبولين المتبقين (أحمد في الصف 2) ثم يرحّله
    const ownerFlagRes = await reqJson(
      baseUrl,
      '/api/volunteers/sheets/' + encodeURIComponent('قبول') + '/rows/2',
      {
        method: 'PATCH',
        body: JSON.stringify({
          updates: {
            'المحافظة': 'القاهرة',
            'ارسال الى أدارة التطوع': 'نعم'
          }
        })
      },
      ownerCookie
    );
    assert.equal(ownerFlagRes.status, 200);

    const exportRes2 = await reqJson(
      baseUrl,
      '/api/volunteers/transfer-accepted',
      { method: 'POST' },
      ownerCookie
    );
    assert.equal(exportRes2.status, 200);
    assert.equal(exportRes2.data.transferredCount, 1);
    assert.equal(exportRes2.data.skippedCount, 1);
    assert.deepEqual(
      exportRes2.data.transferred.map((t) => t.code),
      ['1.3']
    );

    // التحقق من وصولهم لشيت إدارة التطوع الخارجي مع تفاصيل الـ 16 بند
    const extRes = await reqJson(
      baseUrl,
      '/api/departments/modules/main_volunteering',
      {},
      ownerCookie
    );
    assert.equal(extRes.status, 200);
    assert.equal(extRes.data.rows.length, 4);
    const yasminExt = extRes.data.rows.find((r) => r.data['الكود'] === '1.2');
    assert.ok(yasminExt);
    assert.equal(yasminExt.data['الوقت من'], '09:00 ص');
    assert.ok(String(yasminExt.data['تفاصيل']).includes('تاريخ التواصل الاول'));

    // 8. التحقق من النقل الجماعي بين صفحات (قبول / رفض / تأجيل)
    await reqJson(
      baseUrl,
      '/api/volunteers/sheets/' + encodeURIComponent('تأجيل') + '/rows/2',
      {
        method: 'PATCH',
        body: JSON.stringify({
          updates: {
            'الحالة': 'قبول',
            'السبب': 'أنهت الامتحانات وجاهزة الآن',
            'تأكيد المقابلة': true,
            'تأكيد القرار': 'معتمد'
          }
        })
      },
      ownerCookie
    );
    const batchStatusRes = await reqJson(
      baseUrl,
      '/api/volunteers/batch-transfer/status',
      { method: 'POST' },
      ownerCookie
    );
    assert.equal(batchStatusRes.status, 200);
    assert.equal(batchStatusRes.data.totalMoved, 1);
    assert.equal(batchStatusRes.data.movements[0].from, 'تأجيل');
    assert.equal(batchStatusRes.data.movements[0].to, 'قبول');

    // 8b. التحقق من زر "نقل لإدارة التطوع" من صفحة قبول فقط وتوليد الكود الفردي
    const invalidSheetExport = await reqJson(
      baseUrl,
      '/api/volunteers/sheets/' + encodeURIComponent('استمارة تطوع') + '/rows/2/transfer-to-department',
      { method: 'POST' },
      ownerCookie
    );
    assert.equal(invalidSheetExport.status, 400);

    const acceptedSheetAfter = await reqJson(
      baseUrl,
      '/api/volunteers/sheets/' + encodeURIComponent('قبول'),
      {},
      ownerCookie
    );
    const nourhanRow = acceptedSheetAfter.data.rows.find(
      (r) => r.data['الاسم'] === 'نورهان أشرف نبيل'
    );
    assert.ok(nourhanRow);
    const singleAcceptedExport = await reqJson(
      baseUrl,
      '/api/volunteers/sheets/' + encodeURIComponent('قبول') + `/rows/${nourhanRow.rowIndex}/transfer-to-department`,
      { method: 'POST' },
      ownerCookie
    );
    assert.equal(singleAcceptedExport.status, 200);
    assert.equal(singleAcceptedExport.data.code, '24.1');

    // 9. التحقق من تقديم الواجهة المبنية والشعار المحلي
    const spaRes = await fetch(`${baseUrl}/`);
    assert.equal(spaRes.status, 200);
    const spaHtml = await spaRes.text();
    assert.ok(spaHtml.includes('dir="rtl"'));

    const logoRes = await fetch(`${baseUrl}/assets/elislah_logo.png`);
    assert.equal(logoRes.status, 200);
    assert.ok((logoRes.headers.get('content-type') || '').includes('image/png'));
  } finally {
    server.close();
    if (fs.existsSync(DB_PATH)) {
      fs.unlinkSync(DB_PATH);
    }
  }
});
