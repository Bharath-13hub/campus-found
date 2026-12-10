import fs from 'fs';
import path from 'path';
import admin from 'firebase-admin';
import { env } from './env.js';

let firebaseApp = null;
let firestoreDb = null;
let firebaseAuth = null;
let storageBucket = null;
let firebaseInitError = null;

function initFirebaseAdmin() {
  if (firebaseApp) return;

  try {
    let credential = null;

    if (env.firebaseServiceAccountPath) {
      const resolvedPath = path.isAbsolute(env.firebaseServiceAccountPath)
        ? env.firebaseServiceAccountPath
        : path.join(env.rootDir, env.firebaseServiceAccountPath);

      if (fs.existsSync(resolvedPath)) {
        const raw = fs.readFileSync(resolvedPath, 'utf8');
        const serviceAccount = JSON.parse(raw);
        credential = admin.credential.cert(serviceAccount);
      } else {
        firebaseInitError = `Service account file not found at ${resolvedPath}`;
      }
    } else if (env.firebaseProjectId && env.firebaseClientEmail && env.firebasePrivateKey) {
      credential = admin.credential.cert({
        projectId: env.firebaseProjectId,
        clientEmail: env.firebaseClientEmail,
        privateKey: env.firebasePrivateKey
      });
    }

    if (!credential) {
      return;
    }

    firebaseApp = admin.initializeApp({
      credential,
      storageBucket: env.firebaseStorageBucket || undefined
    });

    firestoreDb = admin.firestore();
    firebaseAuth = admin.auth();
    if (env.firebaseStorageBucket) {
      storageBucket = admin.storage().bucket(env.firebaseStorageBucket);
    }
  } catch (err) {
    firebaseInitError = err.message;
    console.warn('[Firebase Admin] Initialization skipped or failed:', err.message);
  }
}

initFirebaseAdmin();

export const isFirebaseAdminReady = Boolean(firebaseApp && firestoreDb && firebaseAuth);
export { firebaseApp, firestoreDb, firebaseAuth, storageBucket, firebaseInitError, admin };
