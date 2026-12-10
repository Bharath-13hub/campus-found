import express from 'express';
import crypto from 'crypto';
import { env } from '../config/env.js';
import { isFirebaseAdminReady } from '../config/firebaseAdmin.js';
import { hashPassword, requireAuth, signSessionToken, verifyPassword } from '../middleware/auth.js';
import { cleanString } from '../middleware/validate.js';
import { dataStore } from '../services/dataStore.js';

const router = express.Router();

function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash: _ignored, ...safe } = user;
  return safe;
}

router.get('/me', requireAuth, async (req, res) => {
  const profile = await dataStore.getUserById(req.user.uid);
  res.json({
    user: sanitizeUser(profile || req.user)
  });
});

router.patch('/me', requireAuth, async (req, res) => {
  const existing = (await dataStore.getUserById(req.user.uid)) || { ...req.user };
  const updates = {
    ...existing,
    uid: req.user.uid,
    displayName: cleanString(req.body.displayName || existing.displayName, 80) || existing.displayName,
    department: cleanString(req.body.department ?? existing.department ?? '', 80),
    studentYear: cleanString(req.body.studentYear ?? existing.studentYear ?? '', 40),
    notifyInApp: req.body.notifyInApp !== undefined ? Boolean(req.body.notifyInApp) : Boolean(existing.notifyInApp ?? true),
    notifyEmail: req.body.notifyEmail !== undefined ? Boolean(req.body.notifyEmail) : Boolean(existing.notifyEmail ?? false),
    // Never allow role escalation from self-service profile updates
    role: existing.role || req.user.role
  };

  const saved = await dataStore.upsertUser(updates);
  res.json({ user: sanitizeUser(saved) });
});

/**
 * Registers or syncs a student account.
 */
router.post('/register', async (req, res) => {
  const displayName = cleanString(req.body.displayName, 80);
  const email = cleanString(req.body.email, 120).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const department = cleanString(req.body.department || '', 80);
  const studentYear = cleanString(req.body.studentYear || '', 40);

  if (isFirebaseAdminReady) {
    if (!req.user) {
      return res.status(401).json({ error: 'Firebase ID token is required to register your profile.' });
    }
    const user = await dataStore.upsertUser({
      uid: req.user.uid,
      email: req.user.email || email,
      displayName: displayName || req.user.displayName || 'Campus Student',
      department,
      studentYear,
      role: 'student',
      notifyInApp: true,
      notifyEmail: false,
      isDemo: false
    });
    return res.status(201).json({ user: sanitizeUser(user) });
  }

  if (dataStore.mode !== 'postgres' && !env.demoModeFlag) {
    return res.status(503).json({ error: 'Authentication database is not configured and demo mode is disabled.' });
  }

  if (!displayName || displayName.length < 2) {
    return res.status(400).json({ error: 'Display name must be at least 2 characters.' });
  }
  if (!email || !email.includes('@')) {
    return res.status(400).json({ error: 'Please provide a valid campus email address.' });
  }
  if (dataStore.mode === 'postgres' && password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const existing = await dataStore.getUserByEmail(email);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const uid = `student_${crypto.randomBytes(6).toString('hex')}`;
  const user = await dataStore.upsertUser({
    uid,
    email,
    passwordHash: password ? hashPassword(password) : '',
    displayName,
    department,
    studentYear,
    role: 'student',
    notifyInApp: true,
    notifyEmail: false,
    isDemo: dataStore.mode === 'demo'
  });

  const token = signSessionToken({
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    isDemo: dataStore.mode === 'demo',
    exp: Date.now() + 7 * 24 * 3600 * 1000
  });

  return res.status(201).json({
    user: sanitizeUser(user),
    token,
    demoMode: dataStore.mode === 'demo'
  });
});

/**
 * Signs in a user.
 */
router.post('/login', async (req, res) => {
  if (isFirebaseAdminReady) {
    if (!req.user) {
      return res.status(401).json({ error: 'Valid Firebase ID token required.' });
    }
    let user = await dataStore.getUserById(req.user.uid);
    if (!user) {
      user = await dataStore.upsertUser({
        uid: req.user.uid,
        email: req.user.email,
        displayName: req.user.displayName,
        role: req.user.role || 'student',
        notifyInApp: true,
        notifyEmail: false,
        isDemo: false
      });
    }
    return res.json({ user: sanitizeUser(user) });
  }

  if (dataStore.mode !== 'postgres' && !env.demoModeFlag) {
    return res.status(503).json({ error: 'Authentication backend is not configured.' });
  }

  const email = cleanString(req.body.email, 120).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const demoAccountId = cleanString(req.body.demoAccountId || '', 60);

  let user = null;
  if (demoAccountId && env.demoModeFlag) {
    user = await dataStore.getUserById(demoAccountId);
    if (user && !user.isDemo) {
      user = null;
    }
  } else if (email) {
    user = await dataStore.getUserByEmail(email);
    if (user && user.passwordHash) {
      if (!password || !verifyPassword(password, user.passwordHash)) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }
    } else if (user && !env.demoModeFlag) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
  }

  if (!user) {
    return res.status(401).json({
      error: 'Account not found or invalid credentials. Register a new account or choose a demo persona.'
    });
  }

  const token = signSessionToken({
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    isDemo: dataStore.mode === 'demo',
    exp: Date.now() + 7 * 24 * 3600 * 1000
  });

  return res.json({
    user: sanitizeUser(user),
    token,
    demoMode: dataStore.mode === 'demo'
  });
});

export default router;
