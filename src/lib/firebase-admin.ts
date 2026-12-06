import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';

const projectId = process.env.FIREBASE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || '';

let adminAuthInstance: Auth | null = null;

if (projectId) {
  try {
    const app = getApps().length ? getApps()[0] : initializeApp({ projectId });
    adminAuthInstance = getAuth(app);
  } catch {
    adminAuthInstance = null;
  }
}

export const firebaseAdminAuth = adminAuthInstance;
