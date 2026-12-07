import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
  type FirestoreSettings,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

function initDb(): Firestore {
  try {
    const settings: FirestoreSettings & { useFetchStreams?: boolean } = {
      experimentalForceLongPolling: true,
      useFetchStreams: false,
    };
    return initializeFirestore(app, settings, firebaseConfig.firestoreDatabaseId);
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = initDb();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIREBASE_API_KEY = firebaseConfig.apiKey;
export const BOOTSTRAPPED_SUPER_ADMIN_EMAILS = [
  'designerpin2@gmail.com',
  'mahishika.digital@gmail.com',
] as const;
export const BOOTSTRAPPED_SUPER_ADMIN_EMAIL = BOOTSTRAPPED_SUPER_ADMIN_EMAILS[0];
export const LIVE_APP_URL = 'https://restro-pink-chi.vercel.app';

export function isBootstrappedSuperAdmin(email?: string | null): boolean {
  const normalized = (email ?? '').trim().toLowerCase();
  return BOOTSTRAPPED_SUPER_ADMIN_EMAILS.some((adminEmail) => adminEmail === normalized);
}

export function sanitizeHttpUrl(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function getRestaurantPublicUrl(customUrl: string | undefined, restaurantId: string): string {
  const safeCustom = sanitizeHttpUrl(customUrl);
  if (safeCustom) return safeCustom;
  return `${LIVE_APP_URL}/?restaurant=${encodeURIComponent(restaurantId)}`;
}

export function getRestaurantLoginUrl(customUrl: string | undefined, restaurantId: string): string {
  const base = getRestaurantPublicUrl(customUrl, restaurantId);
  try {
    const parsed = new URL(base);
    if (!parsed.searchParams.get('restaurant')) {
      parsed.searchParams.set('restaurant', restaurantId);
    }
    parsed.searchParams.set('portal', 'restro-admin');
    return parsed.toString();
  } catch {
    return `${LIVE_APP_URL}/?restaurant=${encodeURIComponent(restaurantId)}&portal=restro-admin`;
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'counters', 'global'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
