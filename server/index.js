import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { initDb } from './db.js';
import {
  bootstrapAdmin,
  clearSessionCookie,
  createSession,
  destroySession,
  getSessionAdmin,
  loginThrottle,
  requireAdmin,
  resetThrottle,
  sessionFromRequest,
  setSessionCookie,
  verifyCredentials,
} from './auth.js';
import { createAdminRouter, createPublicRouter } from './movies.js';
import { DIST_DIR, HOST, PORT, UPLOAD_DIR, ensureStorageDirs } from './config.js';

export async function createApp() {
  ensureStorageDirs();

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "img-src 'self' data: blob:",
        "media-src 'self' blob:",
        "style-src 'self' 'unsafe-inline'",
        "script-src 'self'",
        "font-src 'self' data:",
        "connect-src 'self'",
        "frame-ancestors 'self'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; '),
    );
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, service: 'mana-telugu-cinema' });
  });

  app.post('/api/auth/login', loginThrottle, async (req, res) => {
    const { username, password } = req.body || {};
    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }
    const admin = await verifyCredentials(username, password);
    if (!admin) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }
    resetThrottle(req);
    const token = createSession(admin.id);
    setSessionCookie(req, res, token);
    res.json({ username: admin.username });
  });

  app.get('/api/auth/me', (req, res) => {
    const admin = getSessionAdmin(sessionFromRequest(req));
    if (!admin) {
      res.status(401).json({ error: 'Not signed in' });
      return;
    }
    res.json({ username: admin.username });
  });

  app.post('/api/auth/logout', (req, res) => {
    destroySession(sessionFromRequest(req));
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.use('/api', createPublicRouter());
  app.use('/api/admin', createAdminRouter(requireAdmin));

  // Uploaded posters and videos, with HTTP range support for video seeking.
  app.use(
    '/media',
    express.static(UPLOAD_DIR, {
      index: false,
      dotfiles: 'deny',
      maxAge: '7d',
      acceptRanges: true,
      setHeaders(res) {
        res.setHeader('Cache-Control', 'public, max-age=604800');
      },
    }),
  );

  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Static client build + SPA fallback.
  const indexHtml = path.join(DIST_DIR, 'index.html');
  if (fs.existsSync(DIST_DIR)) {
    app.use(
      express.static(DIST_DIR, {
        index: false,
        maxAge: '1h',
        setHeaders(res, filePath) {
          if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
        },
      }),
    );
  }

  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path.startsWith('/api') || req.path.startsWith('/media')) return next();
    if (!fs.existsSync(indexHtml)) {
      res.status(503).type('text/plain').send('Client build not found. Run "npm run build" first.');
      return;
    }
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(indexHtml);
  });

  app.use((err, req, res, next) => {
    const status = err.status || err.statusCode || 500;
    if (status >= 500) console.error('[error]', err);
    if (res.headersSent) return next(err);
    res.status(status).json({
      error: status >= 500 ? 'Something went wrong on the server.' : err.message || 'Request failed',
    });
  });

  return app;
}

export async function start() {
  await initDb();
  await bootstrapAdmin();
  const app = await createApp();
  return new Promise((resolve) => {
    const server = app.listen(PORT, HOST, () => {
      console.log(`MANA TELUGU CINEMA listening on http://${HOST}:${PORT}`);
      resolve(server);
    });
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename);
if (isMain) {
  start().catch((err) => {
    console.error('Failed to start server', err);
    process.exit(1);
  });
}
