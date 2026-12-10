import crypto from 'crypto';
import { firebaseAuth, isFirebaseAdminReady } from '../config/firebaseAdmin.js';
import { env } from '../config/env.js';
import { dataStore } from '../services/dataStore.js';

// Ephemeral HMAC secret for demo-mode session tokens (not used in Firebase production mode)
const DEMO_TOKEN_SECRET = crypto.randomBytes(32).toString('hex');

export function signDemoToken(payload) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', DEMO_TOKEN_SECRET).update(encoded).digest('base64url');
  return `demo.${encoded}.${sig}`;
}

export function verifyDemoToken(token) {
  if (!token || typeof token !== 'string' || !token.startsWith('demo.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  const expected = crypto.createHmac('sha256', DEMO_TOKEN_SECRET).update(encoded).digest('base64url');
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

  // Production path: verify Firebase ID Token via Firebase Admin SDK
  if (isFirebaseAdminReady && !token.startsWith('demo.')) {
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

  // Demo mode path (isolated sample environment when Firebase Admin is not configured)
  if (env.demoModeFlag && !isFirebaseAdminReady) {
    const payload = verifyDemoToken(token);
    if (payload) {
      const user = await dataStore.getUserById(payload.uid);
      if (user) {
        req.user = {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
          role: user.role,
          isDemo: true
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
