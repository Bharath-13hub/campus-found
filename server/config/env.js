import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(ROOT_DIR, '.env') });

function isRealValue(val) {
  if (!val || typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  const placeholders = [
    'your_gemini_api_key_here',
    'your-firebase-project-id',
    'your_firebase_web_api_key',
    'YOUR_PRIVATE_KEY_HERE',
    '[YOUR-DATABASE-PASSWORD]',
    '[YOUR-PROJECT-REF]'
  ];
  return !placeholders.some((p) => trimmed.includes(p));
}

function parseIntSafe(val, fallback) {
  const n = Number.parseInt(val, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const env = {
  rootDir: ROOT_DIR,
  port: parseIntSafe(process.env.PORT, 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  appOrigin: process.env.APP_ORIGIN || 'http://localhost:3000',
  demoModeFlag: (process.env.DEMO_MODE || 'true').toLowerCase() === 'true',

  // Supabase / PostgreSQL (server-side only)
  databaseUrl: isRealValue(process.env.DATABASE_URL) ? process.env.DATABASE_URL.trim() : '',
  sessionSecret: (process.env.SESSION_SECRET || '').trim(),

  // Gemini API (server-side only)
  geminiApiKey: isRealValue(process.env.GEMINI_API_KEY) ? process.env.GEMINI_API_KEY.trim() : '',
  geminiModel: (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim(),

  // Firebase Admin
  firebaseServiceAccountPath: process.env.FIREBASE_SERVICE_ACCOUNT_PATH || '',
  firebaseProjectId: isRealValue(process.env.FIREBASE_PROJECT_ID) ? process.env.FIREBASE_PROJECT_ID.trim() : '',
  firebaseClientEmail: isRealValue(process.env.FIREBASE_CLIENT_EMAIL) ? process.env.FIREBASE_CLIENT_EMAIL.trim() : '',
  firebasePrivateKey: isRealValue(process.env.FIREBASE_PRIVATE_KEY)
    ? process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n').trim()
    : '',
  firebaseStorageBucket: isRealValue(process.env.FIREBASE_STORAGE_BUCKET)
    ? process.env.FIREBASE_STORAGE_BUCKET.trim()
    : '',

  // Public Firebase Web SDK config (safe to expose to browser)
  firebaseWebConfig: {
    apiKey: isRealValue(process.env.FIREBASE_WEB_API_KEY) ? process.env.FIREBASE_WEB_API_KEY.trim() : '',
    authDomain: isRealValue(process.env.FIREBASE_WEB_AUTH_DOMAIN) ? process.env.FIREBASE_WEB_AUTH_DOMAIN.trim() : '',
    projectId: isRealValue(process.env.FIREBASE_WEB_PROJECT_ID) ? process.env.FIREBASE_WEB_PROJECT_ID.trim() : '',
    storageBucket: isRealValue(process.env.FIREBASE_WEB_STORAGE_BUCKET) ? process.env.FIREBASE_WEB_STORAGE_BUCKET.trim() : '',
    messagingSenderId: isRealValue(process.env.FIREBASE_WEB_MESSAGING_SENDER_ID)
      ? process.env.FIREBASE_WEB_MESSAGING_SENDER_ID.trim()
      : '',
    appId: isRealValue(process.env.FIREBASE_WEB_APP_ID) ? process.env.FIREBASE_WEB_APP_ID.trim() : ''
  },

  // Matching & Upload Rules
  matchDateWindowDays: parseIntSafe(process.env.MATCH_DATE_WINDOW_DAYS, 14),
  matchMinConfidenceScore: parseIntSafe(process.env.MATCH_MIN_CONFIDENCE_SCORE, 45),
  maxUploadSizeMb: parseIntSafe(process.env.MAX_UPLOAD_SIZE_MB, 5),

  // Optional notifications
  notificationWebhookUrl: (process.env.NOTIFICATION_WEBHOOK_URL || '').trim(),
  smtpHost: (process.env.SMTP_HOST || '').trim(),
  fcmEnabled: (process.env.FCM_ENABLED || 'false').toLowerCase() === 'true'
};

export const isGeminiConfigured = Boolean(env.geminiApiKey);
export const isFirebaseWebConfigured = Boolean(
  env.firebaseWebConfig.apiKey && env.firebaseWebConfig.projectId && env.firebaseWebConfig.authDomain
);
