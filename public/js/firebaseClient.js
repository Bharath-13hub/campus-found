let firebaseModules = null;
let appInstance = null;
let authInstance = null;
let storageInstance = null;

const FIREBASE_CDN = 'https://www.gstatic.com/firebasejs/10.13.2';

export async function initFirebaseClient(firebaseConfig) {
  if (!firebaseConfig?.apiKey || !firebaseConfig?.projectId) return false;
  if (appInstance) return true;

  try {
    const [appMod, authMod, storageMod] = await Promise.all([
      import(`${FIREBASE_CDN}/firebase-app.js`),
      import(`${FIREBASE_CDN}/firebase-auth.js`),
      import(`${FIREBASE_CDN}/firebase-storage.js`)
    ]);

    firebaseModules = { appMod, authMod, storageMod };
    appInstance = appMod.initializeApp(firebaseConfig);
    authInstance = authMod.getAuth(appInstance);
    storageInstance = storageMod.getStorage(appInstance);
    return true;
  } catch (err) {
    console.warn('[Firebase Client] Failed to initialize Firebase Web SDK:', err);
    return false;
  }
}

export async function getFreshFirebaseToken() {
  if (!authInstance?.currentUser) return null;
  return authInstance.currentUser.getIdToken();
}

export async function signUpWithFirebase({ email, password, displayName }) {
  if (!authInstance || !firebaseModules) {
    throw new Error('Firebase Authentication is not initialized.');
  }
  const { createUserWithEmailAndPassword, updateProfile } = firebaseModules.authMod;
  const cred = await createUserWithEmailAndPassword(authInstance, email, password);
  if (displayName) {
    await updateProfile(cred.user, { displayName });
  }
  const token = await cred.user.getIdToken(true);
  return { cred, token };
}

export async function signInWithFirebase({ email, password }) {
  if (!authInstance || !firebaseModules) {
    throw new Error('Firebase Authentication is not initialized.');
  }
  const { signInWithEmailAndPassword } = firebaseModules.authMod;
  const cred = await signInWithEmailAndPassword(authInstance, email, password);
  const token = await cred.user.getIdToken(true);
  return { cred, token };
}

export async function signOutFirebase() {
  if (authInstance && firebaseModules) {
    await firebaseModules.authMod.signOut(authInstance);
  }
}

export async function uploadImageToFirebaseStorage(file, userId) {
  if (!storageInstance || !firebaseModules) return null;
  const { ref, uploadBytes, getDownloadURL } = firebaseModules.storageMod;
  const safeName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const fileRef = ref(storageInstance, `reports/${userId}/${safeName}`);
  await uploadBytes(fileRef, file, { contentType: file.type });
  return getDownloadURL(fileRef);
}
