import express from 'express';
import crypto from 'crypto';
import { env } from '../config/env.js';
import { isFirebaseAdminReady } from '../config/firebaseAdmin.js';
import { requireAuth, signDemoToken } from '../middleware/auth.js';
import { cleanString } from '../middleware/validate.js';
import { dataStore } from '../services/dataStore.js';

const router = express.Router();

router.get('/me', requireAuth, async (req, res) => {
  const profile = await dataStore.getUserById(req.user.uid);
  res.json({
    user: profile || req.user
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
  res.json({ user: saved });
});

/**
 * Registers or syncs a student account.
 * In Firebase production mode: requires verified Bearer token from Firebase Auth client signup.
 * In Demo mode: creates an isolated demo student account and issues a signed demo token.
 */
router.post('/register', async (req, res) => {
  const displayName = cleanString(req.body.displayName, 80);
  const email = cleanString(req.body.email, 120).toLowerCase();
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
    return res.status(201).json({ user });
  }

  if (!env.demoModeFlag) {
    return res.status(503).json({ error: 'Firebase Authentication is not configured and demo mode is disabled.' });
  }

  if (!displayName || displayName.length < 2) {
    return res.status(400).json({ error: 'Display name must be at least 2 characters.' });
  }
  if (!email || !email.includes('@')) {
    return res.status(400).json({ error: 'Please provide a valid campus email address.' });
  }

  const existing = await dataStore.getUserByEmail(email);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists in demo mode.' });
  }

  const uid = `demo_student_${crypto.randomBytes(4).toString('hex')}`;
  const user = await dataStore.upsertUser({
    uid,
    email,
    displayName,
    department,
    studentYear,
    role: 'student',
    notifyInApp: true,
    notifyEmail: false,
    isDemo: true
  });

  const token = signDemoToken({
    uid: user.uid,
    role: user.role,
    exp: Date.now() + 24 * 3600 * 1000
  });

  return res.status(201).json({ user, token, demoMode: true });
});

/**
 * Signs in a user.
 * In Firebase mode: verifies client Firebase ID token and ensures user profile exists.
 * In Demo mode: signs into a demo student or demo admin account.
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
    return res.json({ user });
  }

  if (!env.demoModeFlag) {
    return res.status(503).json({ error: 'Firebase Authentication is not configured.' });
  }

  const email = cleanString(req.body.email, 120).toLowerCase();
  const demoAccountId = cleanString(req.body.demoAccountId || '', 60);

  let user = null;
  if (demoAccountId) {
    user = await dataStore.getUserById(demoAccountId);
  } else if (email) {
    user = await dataStore.getUserByEmail(email);
  }

  if (!user) {
    return res.status(401).json({
      error: 'Demo account not found. Choose one of the demo accounts or register a new student account.'
    });
  }

  const token = signDemoToken({
    uid: user.uid,
    role: user.role,
    exp: Date.now() + 24 * 3600 * 1000
  });

  return res.json({ user, token, demoMode: true });
});

export default router;
