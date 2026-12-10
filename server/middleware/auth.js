import crypto from 'crypto';
import { firebaseAuth, isFirebaseAdminReady } from '../config/firebaseAdmin.js';
import { env } from '../config/env.js';
import { dataStore } from '../services/dataStore.js';

const SESSION_HMAC_SECRET =
  env.sessionSecret ||
  crypto
    .createHash('sha256')
    .update(env.databaseUrl || process.env.VERCEL_PROJECT_ID || 'campusfound-demo-session-key')
    .digest('hex');

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  try {
    const derived = crypto.scryptSync(String(password), salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

export function signSessionToken(payload) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_HMAC_SECRET).update(encoded).digest('base64url');
  return `cf.${encoded}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  if (!token.startsWith('cf.') && !token.startsWith('demo.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_HMAC_SECRET).update(encoded).digest('base64url');
  try {
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (payload.exp && Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function authenticateOptional(req, _res, next) {
  req.user = null;
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return next();

  // Firebase production path: verify Firebase ID Token via Firebase Admin SDK
  if (isFirebaseAdminReady && !token.startsWith('cf.') && !token.startsWith('demo.')) {
    try {
      const decoded = await firebaseAuth.verifyIdToken(token);
      const profile = await dataStore.getUserById(decoded.uid);
      const role = decoded.role || profile?.role || 'student';
      req.user = {
        uid: decoded.uid,
        email: decoded.email || profile?.email || '',
        displayName: profile?.displayName || decoded.name || 'Campus Student',
        role: role === 'admin' ? 'admin' : 'student',
        isDemo: false
      };
      return next();
    } catch {
      return next();
    }
  }

  // PostgreSQL (Supabase) or Demo mode signed session token
  if (dataStore.mode === 'postgres' || (env.demoModeFlag && !isFirebaseAdminReady)) {
    const payload = verifySessionToken(token);
    if (payload) {
      let user = await dataStore.getUserById(payload.uid);
      // In serverless Demo Mode, a newly registered demo user on another instance
      // can be safely restored from the HMAC-verified session token.
      if (!user && dataStore.mode === 'demo' && payload.isDemo && payload.uid && payload.email) {
        user = await dataStore.upsertUser({
          uid: payload.uid,
          email: payload.email,
          displayName: payload.displayName || 'Campus Student',
          role: payload.role === 'admin' ? 'admin' : 'student',
          notifyInApp: true,
          notifyEmail: false,
          isDemo: true
        });
      }
      if (user) {
        req.user = {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
          role: user.role,
          isDemo: Boolean(user.isDemo)
        };
      }
    }
  }

  return next();
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      error: 'Authentication required. Please sign in to continue.'
    });
  }
  return next();
}

export function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (req.user.role !== 'admin') {
    return res.status(403).json({
      error: 'Administrator privileges are required for this action.'
    });
  }
  return next();
}
