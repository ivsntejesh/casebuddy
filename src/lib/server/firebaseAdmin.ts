// Server-only: Firebase Admin SDK. Never import this from a component.
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

/**
 * Accepts the key however it was pasted into the host's env settings: wrapped in quotes
 * (hosts like Vercel keep them literally), with literal "\n" sequences, real newlines, or CRLF.
 */
function normalizePrivateKey(raw: string | undefined): string | undefined {
  const key = unquote(raw);
  if (!key) return undefined;
  return key.replace(/\\n/g, '\n').replace(/\r\n?/g, '\n').trim() + '\n';
}

/** Trims an env value and removes one pair of surrounding quotes, if present. */
function unquote(raw: string | undefined): string | undefined {
  let value = raw?.trim();
  if (!value) return undefined;
  if (value.length >= 2 && (value[0] === '"' || value[0] === "'") && value.endsWith(value[0])) {
    value = value.slice(1, -1).trim();
  }
  return value || undefined;
}

function getAdminApp(): App {
  const existing = getApps();
  if (existing.length) return existing[0];

  const projectId =
    unquote(process.env.FIREBASE_ADMIN_PROJECT_ID) || unquote(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID);
  const clientEmail = unquote(process.env.FIREBASE_ADMIN_CLIENT_EMAIL);
  const privateKey = normalizePrivateKey(process.env.FIREBASE_ADMIN_PRIVATE_KEY);

  if (!projectId || !clientEmail || !privateKey) {
    throw new Error(
      'Firebase Admin is not configured. Set FIREBASE_ADMIN_CLIENT_EMAIL and FIREBASE_ADMIN_PRIVATE_KEY.'
    );
  }
  if (!/^-----BEGIN PRIVATE KEY-----\n[\s\S]+\n-----END PRIVATE KEY-----\n?$/.test(privateKey)) {
    // Otherwise this surfaces later as an opaque gRPC "DECODER routines::unsupported" error.
    throw new Error(
      'FIREBASE_ADMIN_PRIVATE_KEY is malformed. Paste the private_key value from the service-account JSON.'
    );
  }

  return initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
}

export const adminAuth = () => getAuth(getAdminApp());
export const adminDb = () => getFirestore(getAdminApp());
