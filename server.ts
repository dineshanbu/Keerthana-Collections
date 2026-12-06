import 'dotenv/config';
import fs from 'fs';
import http from 'http';
import path from 'path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import authRoutes from './server/routes/authRoutes.ts';
import catalogRoutes from './server/routes/catalogRoutes.ts';
import commerceRoutes from './server/routes/commerceRoutes.ts';
import adminRoutes from './server/routes/adminRoutes.ts';
import adminIntegrationsRoutes from './server/routes/adminIntegrationsRoutes.ts';
import adminCatalogConfigRoutes from './server/routes/adminCatalogConfigRoutes.ts';
import notificationRoutes from './server/routes/notificationRoutes.ts';
import analyticsRoutes from './server/routes/analyticsRoutes.ts';
import { ensureBaselineContent } from './server/services/seedService.ts';
import { checkpointLocalDb, closeDatabase, initializeDatabase } from './src/db/index.ts';
import {
  ensureDefaultAnnouncements,
  ensureDefaultAttributes,
} from './server/services/catalogConfigService.ts';
import { ensureDefaultShippingSettings } from './server/services/shippingService.ts';
import { startEmailWorker } from './server/services/emailService.ts';
import { initRealtimeServer } from './server/services/realtimeService.ts';
import { startNotificationScheduler } from './server/services/notificationService.ts';

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 5000);
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
      frameguard: false,
    })
  );

  app.use(
    cors({
      origin: (origin, cb) => cb(null, origin || true),
      credentials: true,
    })
  );

  app.use(express.json({
    limit: '4mb',
    verify: (req, _res, buffer) => {
      if ((req as any).originalUrl?.endsWith('/payments/webhook')) (req as any).rawBody = Buffer.from(buffer);
    },
  }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  // Rate limit auth endpoints
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
  });

  // Health & SEO endpoints
  app.get('/api/v1/health', (_req, res) => {
    res.json({ success: true, status: 'ok', service: 'Keerthana Collections API' });
  });

  app.get('/robots.txt', (_req, res) => {
    res.type('text/plain').send('User-agent: *\nAllow: /\nDisallow: /admin\n');
  });

  app.get('/sitemap.xml', (_req, res) => {
    const base = process.env.APP_URL || 'http://localhost:5000';
    const urls = ['/', '/sarees', '/about-us', '/contact-us', '/faqs'];
    const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls
      .map((u) => `<url><loc>${base}${u}</loc></url>`)
      .join('')}</urlset>`;
    res.type('application/xml').send(xml);
  });

  // Path-confined upload serving (no directory traversal)
  const uploadsDir = path.resolve(process.cwd(), 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  app.get('/uploads/:filename', (req, res) => {
    const safeName = path.basename(String(req.params.filename || ''));
    const fullPath = path.resolve(uploadsDir, safeName);
    if (!fullPath.startsWith(uploadsDir) || !fs.existsSync(fullPath)) {
      return res.status(404).json({ success: false, error: 'File not found.' });
    }
    return res.sendFile(fullPath);
  });

  // Mount REST API v1
  const notificationLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.use('/api/v1/analytics/events', rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
  }));

  const sensitiveOtpLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, error: 'Too many verification requests. Please wait a few minutes.' },
  });

  app.use('/api/v1/auth/register', sensitiveOtpLimiter);
  app.use('/api/v1/auth/resend-email-otp', sensitiveOtpLimiter);
  app.use('/api/v1/auth/verify-email-otp', sensitiveOtpLimiter);
  app.use('/api/v1/auth/forgot-password', sensitiveOtpLimiter);
  app.use('/api/v1/auth/reset-password', sensitiveOtpLimiter);
  app.use('/api/v1/auth', authLimiter, authRoutes);
  app.use('/api/v1', analyticsRoutes);
  app.get('/api/v1/unsubscribe', (req, res, next) => {
    req.url = '/unsubscribe' + (req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '');
    authRoutes(req, res, next);
  });
  app.post('/api/v1/unsubscribe', (req, res, next) => {
    req.url = '/unsubscribe';
    authRoutes(req, res, next);
  });
  app.use('/api/v1/notifications', notificationLimiter);
  app.use('/api/v1/admin/notifications', notificationLimiter);
  app.use('/api/v1', notificationRoutes);
  app.use('/api/v1', catalogRoutes);
  app.use('/api/v1', commerceRoutes);
  app.use('/api/v1/admin', adminCatalogConfigRoutes);
  app.use('/api/v1/admin', adminIntegrationsRoutes);
  app.use('/api/v1/admin', adminRoutes);

  // API 404 JSON fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ success: false, error: 'API endpoint not found.' });
  });

  const httpServer = http.createServer(app);

  // Frontend Vite middleware in dev, static dist in prod
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Centralized error handler
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('Unhandled server error:', err);
    res.status(err?.status || 500).json({
      success: false,
      error: err?.message || 'Internal server error.',
    });
  });

  console.log('Initializing database and applying migrations...');
  await initializeDatabase();
  console.log('Loading baseline store content...');
  await ensureBaselineContent();
  console.log('Loading shipping defaults...');
  await ensureDefaultShippingSettings();
  console.log('Loading announcement defaults...');
  await ensureDefaultAnnouncements();
  console.log('Loading catalog attributes...');
  await ensureDefaultAttributes();
  await checkpointLocalDb();
  console.log('Store initialization complete. Starting background services...');
  startEmailWorker();

  initRealtimeServer(httpServer);
  startNotificationScheduler();

  const checkpointTimer = setInterval(() => {
    void checkpointLocalDb();
  }, 15000);
  checkpointTimer.unref();

  let shuttingDown = false;
  const gracefulShutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    clearInterval(checkpointTimer);
    await new Promise<void>((resolve) => {
      httpServer.close(() => resolve());
      setTimeout(resolve, 2000).unref();
    });
    await closeDatabase();
    process.exit(0);
  };
  process.on('SIGINT', () => {
    void gracefulShutdown();
  });
  process.on('SIGTERM', () => {
    void gracefulShutdown();
  });
  process.on('SIGBREAK', () => {
    void gracefulShutdown();
  });

  httpServer.on('error', (err: any) => {
    console.error(`HTTP server error on port ${PORT}:`, err?.message || err);
    void closeDatabase().finally(() => process.exit(1));
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Keerthana Collections server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Unable to start Keerthana Collections:', err);
  process.exit(1);
});
