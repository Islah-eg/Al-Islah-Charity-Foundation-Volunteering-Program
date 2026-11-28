import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT_DIR } from './config.js';
import authRoutes from './routes/authRoutes.js';
import volunteerRoutes from './routes/volunteerRoutes.js';
import userRoutes from './routes/userRoutes.js';
import departmentRoutes from './routes/departmentRoutes.js';
import { syncEngine } from './services/syncEngine.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  // رؤوس أمان أساسية ومنع كشف أي روابط أو معرفات خارجية
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  // تقديم الشعار والملفات المحلية من مجلد assets
  app.use('/assets', express.static(path.join(ROOT_DIR, 'assets')));

  app.get('/api/health', (req, res) => {
    res.json({
      ok: true,
      service: 'مؤسسة الإصلاح الخيرية - منظومة التطوع',
      connection: syncEngine.getConnectionInfo()
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/volunteers', volunteerRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/departments', departmentRoutes);

  // في بيئة الإنتاج: تقديم واجهة SPA المبنية في dist/
  const distDir = path.join(ROOT_DIR, 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}
