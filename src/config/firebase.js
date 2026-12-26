import admin from 'firebase-admin';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { createFirestoreRestClient } from './firestoreClient.js';

dotenv.config();

let db = null;
let isInitialized = false;

export const initializeFirebase = () => {
  if (isInitialized) return db;
  if (process.env.FIRESTORE_MODE === 'memory') {
    isInitialized = true;
    db = null;
    console.log('Firestore running in explicit in-memory test mode.');
    return db;
  }
  if (admin.apps && admin.apps.length > 0) {
    db = admin.firestore();
    isInitialized = true;
    return db;
  }

  try {
    const targetProjectId = process.env.FIREBASE_PROJECT_ID || 'lights---personal-finance-app';

    // 1. Try Service Account JSON from FIREBASE_SERVICE_ACCOUNT_KEY (raw JSON or base64 encoded)
    if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
      try {
        const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY.trim();
        const decoded = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
        const serviceAccount = JSON.parse(decoded);
        if (serviceAccount.private_key && serviceAccount.client_email) {
          admin.initializeApp({
            credential: admin.credential.cert(serviceAccount)
          });
          db = admin.firestore();
          isInitialized = true;
          console.log(`✅ Firebase Admin SDK initialized via FIREBASE_SERVICE_ACCOUNT_KEY (${serviceAccount.project_id})`);
          return db;
        }
      } catch (err) {
        console.warn('FIREBASE_SERVICE_ACCOUNT_KEY parse warning:', err.message);
      }
    }

    // 2. Try Service Account JSON file path from ENV or default local secrets file
    const defaultSecretsPath = path.join(process.cwd(), 'secrets', 'firebase-admin.json');
    const keyPath = process.env.FIREBASE_KEY_PATH || (fs.existsSync(defaultSecretsPath) ? defaultSecretsPath : path.join(process.cwd(), 'google-services.json'));
    if (fs.existsSync(keyPath)) {
      try {
        const serviceAccount = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
        if (serviceAccount.private_key && serviceAccount.project_id === targetProjectId) {
          admin.initializeApp({
            credential: admin.credential.cert(serviceAccount)
          });
          db = admin.firestore();
          isInitialized = true;
          console.log(`✅ Firebase Admin SDK initialized via key file: ${keyPath}`);
          return db;
        }
      } catch (err) {
        console.warn('Admin key parse warning:', err.message);
      }
    }

    // 3. Direct Application Firebase REST Config (requires explicit FIREBASE_API_KEY)
    const projectId = targetProjectId;
    const apiKey = process.env.FIREBASE_API_KEY;

    if (projectId && apiKey) {
      db = createFirestoreRestClient({ projectId, apiKey });
      isInitialized = true;
      console.log(`✅ Firebase Firestore connected directly to application project: ${projectId}`);
      return db;
    }

    console.log('⚠️ Firebase credentials not configured. Running in Mock/Dry-Run mode.');
    return null;
  } catch (error) {
    console.error('❌ Firebase initialization error:', error.message);
    return null;
  }
};

export const getFirestore = () => {
  if (!isInitialized) {
    return initializeFirebase();
  }
  return db;
};

export const isFirebaseConfigured = () => {
  if (!isInitialized) {
    initializeFirebase();
  }
  return isInitialized && db !== null;
};
