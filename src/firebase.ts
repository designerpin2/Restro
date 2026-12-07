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

export const RESERVED_USERNAMES = new Set([
  'super-admin-login',
  'restro-login',
  'admin',
  'login',
  'api',
  'assets',
  'src',
  'r',
  'menu',
  'kitchen',
  'track',
  'favicon.ico',
]);

export function sanitizeUsername(raw?: string): string {
  const cleaned = (raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_-]+/g, '')
    .replace(/^[^a-z0-9]+/, '')
    .slice(0, 40);
  if (cleaned.length < 2) return '';
  if (RESERVED_USERNAMES.has(cleaned)) return '';
  return cleaned;
}

export function sanitizeHttpUrl(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  const withProtocol =
    /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function getRestaurantPublicUrl(
  customUrl: string | undefined,
  restaurantId: string,
  username?: string
): string {
  const safeUsername = sanitizeUsername(username);
  const safeCustom = sanitizeHttpUrl(customUrl);
  if (safeCustom) {
    if (safeUsername) {
      try {
        const parsed = new URL(safeCustom);
        // If customUrl already ends with /<username> or has a custom path, keep it; otherwise append /<username>
        if (parsed.pathname === '/' || parsed.pathname === '') {
          return `${parsed.origin}/${encodeURIComponent(safeUsername)}`;
        }
      } catch {
        // Fall through
      }
    }
    return safeCustom;
  }
  if (safeUsername) {
    return `${LIVE_APP_URL}/${encodeURIComponent(safeUsername)}`;
  }
  return `${LIVE_APP_URL}/?restaurant=${encodeURIComponent(restaurantId)}`;
}

export function getRestaurantLoginUrl(
  customUrl: string | undefined,
  restaurantId: string,
  username?: string
): string {
  const safeUsername = sanitizeUsername(username);
  const slug = safeUsername || restaurantId;
  const base = getRestaurantPublicUrl(customUrl, restaurantId, username);
  try {
    const parsed = new URL(base);
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    if (cleanPath && cleanPath !== '/') {
      const basePath = cleanPath.endsWith('/login') ? cleanPath : `${cleanPath}/login`;
      return `${parsed.origin}${basePath}`;
    }
    return `${parsed.origin}/${encodeURIComponent(slug)}/login`;
  } catch {
    return `${LIVE_APP_URL}/${encodeURIComponent(slug)}/login`;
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
