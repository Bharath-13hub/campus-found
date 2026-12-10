import express from 'express';
import path from 'path';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

import { env, isGeminiConfigured } from './config/env.js';
import { isFirebaseAdminReady } from './config/firebaseAdmin.js';
import { getPostgresError, isPostgresReady } from './config/postgresDb.js';
import { authenticateOptional } from './middleware/auth.js';
import { dataStore } from './services/dataStore.js';

import configRoutes from './routes/config.js';
import authRoutes from './routes/auth.js';
import reportRoutes from './routes/reports.js';
import matchRoutes from './routes/matches.js';
import claimRoutes from './routes/claims.js';
import notificationRoutes from './routes/notifications.js';
import aiRoutes from './routes/ai.js';
import adminRoutes from './routes/admin.js';

const app = express();

// Trust reverse proxy headers (required on Vercel / production proxies for rate limiting)
app.set('trust proxy', 1);

let initPromise = null;
function ensureInitialized() {
  if (!initPromise) {
    initPromise = dataStore.initialize().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

// Security headers (allowing Firebase CDN & data-URI previews)
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://www.gstatic.com', 'https://apis.google.com'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https://storage.googleapis.com', 'https://firebasestorage.googleapis.com'],
        connectSrc: [
          "'self'",
          'https://identitytoolkit.googleapis.com',
          'https://securetoken.googleapis.com',
          'https://firestore.googleapis.com',
          'https://firebasestorage.googleapis.com'
        ],
        frameSrc: ["'self'", 'https://*.firebaseapp.com']
      }
    }
  })
);

app.use(
  cors({
    origin:
      env.nodeEnv === 'production' && env.appOrigin !== 'http://localhost:3000'
        ? [env.appOrigin, /\.vercel\.app$/i]
        : true,
    credentials: true
  })
);

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false
});
app.use('/api', apiLimiter);

// Ensure database/dataStore is initialized on serverless cold starts before API handlers run
app.use('/api', async (_req, _res, next) => {
  try {
    await ensureInitialized();
    next();
  } catch (err) {
    next(err);
  }
});

// Attach req.user if valid token present
app.use(authenticateOptional);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    mode: dataStore.mode,
    postgresReady: isPostgresReady(),
    postgresError: getPostgresError(),
    firebaseAdminReady: isFirebaseAdminReady,
    geminiConfigured: isGeminiConfigured,
    timestamp: new Date().toISOString()
  });
});

// API Routes
app.use('/api/config', configRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/matches', matchRoutes);
app.use('/api/claims', claimRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/admin', adminRoutes);

// Static Frontend
const publicDir = path.join(env.rootDir, 'public');
app.use(express.static(publicDir));

// SPA Fallback (skip /api paths)
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  return res.sendFile(path.join(publicDir, 'index.html'));
});

// Centralized Error Handler
app.use((err, _req, res, _next) => {
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({
      error: `Uploaded image exceeds maximum allowed size (${env.maxUploadSizeMb} MB).`
    });
  }
  if (err?.message && err.message.includes('images are allowed')) {
    return res.status(400).json({ error: err.message });
  }
  console.error('[Server Error]', err);
  return res.status(err.status || 500).json({
    error: err.message || 'An unexpected server error occurred.'
  });
});

async function startServer() {
  await ensureInitialized();

  app.listen(env.port, () => {
    console.log(`\nCampusFound server running at http://localhost:${env.port}`);
    console.log(`  Data Mode     : ${dataStore.mode.toUpperCase()}`);
    console.log(`  Supabase PG   : ${isPostgresReady() ? 'Connected' : env.databaseUrl ? `Failed (${getPostgresError()})` : 'Not configured'}`);
    console.log(`  Firebase Admin: ${isFirebaseAdminReady ? 'Connected' : 'Not configured'}`);
    console.log(`  Gemini AI     : ${isGeminiConfigured ? `Enabled (${env.geminiModel})` : 'Not configured (using safe fallback)'}\n`);
  });
}

if (!process.env.VERCEL) {
  startServer();
}

export { app, ensureInitialized };
export default app;
