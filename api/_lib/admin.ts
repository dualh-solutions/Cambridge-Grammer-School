import {
  cert,
  getApp,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

type RawServiceAccount = ServiceAccount & {
  project_id?: string;
  client_email?: string;
  private_key?: string;
};

function parseServiceAccountFromBase64(b64: string): ServiceAccount {
  let decoded: string;
  try {
    decoded = Buffer.from(b64, 'base64').toString('utf8');
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_B64 is not valid base64');
  }

  let parsed: RawServiceAccount;
  try {
    parsed = JSON.parse(decoded) as RawServiceAccount;
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_B64 did not decode to valid JSON');
  }

  const projectId = parsed.projectId ?? parsed.project_id;
  const clientEmail = parsed.clientEmail ?? parsed.client_email;
  const rawPrivateKey = parsed.privateKey ?? parsed.private_key;

  if (!projectId || !clientEmail || !rawPrivateKey) {
    throw new Error('Decoded service account JSON is missing required fields');
  }

  return {
    projectId,
    clientEmail,
    // Ensure escaped "\n" sequences in JSON private keys become real newlines.
    privateKey: rawPrivateKey.replace(/\\n/g, '\n'),
  };
}

/**
 * Initializes and returns the singleton Firebase Admin app instance.
 * Supports FIREBASE_SERVICE_ACCOUNT_B64 in production/preview and Firebase Emulators locally.
 */
export function getAdminApp(): App {
  if (getApps().length > 0) {
    return getApp();
  }

  const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_B64?.trim();
  if (b64) {
    const serviceAccount = parseServiceAccountFromBase64(b64);
    return initializeApp({
      credential: cert(serviceAccount),
    });
  }

  const usingEmulator =
    Boolean(process.env.FIRESTORE_EMULATOR_HOST) ||
    Boolean(process.env.FIREBASE_AUTH_EMULATOR_HOST);
  if (usingEmulator) {
    const projectId =
      process.env.GCLOUD_PROJECT ||
      process.env.FIREBASE_PROJECT_ID ||
      process.env.VITE_FIREBASE_PROJECT_ID ||
      'demo-cambridge-school';
    return initializeApp({ projectId });
  }

  throw new Error(
    'FIREBASE_SERVICE_ACCOUNT_B64 is not set (and no Firebase Emulator env vars were detected)',
  );
}

export function getAdminDb(): Firestore {
  return getFirestore(getAdminApp());
}

export function getAdminAuth(): Auth {
  return getAuth(getAdminApp());
}
