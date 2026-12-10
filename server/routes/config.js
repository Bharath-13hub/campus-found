import express from 'express';
import { env, isFirebaseWebConfigured, isGeminiConfigured } from '../config/env.js';
import { isFirebaseAdminReady } from '../config/firebaseAdmin.js';
import { ITEM_CATEGORIES, RECOVERY_STATES } from '../middleware/validate.js';
import { dataStore } from '../services/dataStore.js';

const router = express.Router();

router.get('/public', async (_req, res) => {
  const campusLocations = await dataStore.listCampusLocations();

  res.json({
    appName: 'CampusFound',
    mode: dataStore.mode,
    demoMode: env.demoModeFlag && !isFirebaseAdminReady,
    postgresConnected: dataStore.mode === 'postgres',
    firebaseAuthEnabled: isFirebaseAdminReady && isFirebaseWebConfigured,
    firebaseConfig: isFirebaseWebConfigured ? env.firebaseWebConfig : null,
    geminiConfigured: isGeminiConfigured,
    matchDateWindowDays: env.matchDateWindowDays,
    matchMinConfidenceScore: env.matchMinConfidenceScore,
    maxUploadSizeMb: env.maxUploadSizeMb,
    categories: ITEM_CATEGORIES,
    recoveryStates: RECOVERY_STATES,
    campusLocations
  });
});

export default router;
