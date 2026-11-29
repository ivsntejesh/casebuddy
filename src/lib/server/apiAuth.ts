// Server-only: verifies the Firebase ID token sent by the client on every API call.
import type { NextApiRequest, NextApiResponse } from 'next';
import { adminAuth } from './firebaseAdmin';
import { isUserAdmin } from '../adminConfig';

export interface AuthedUser {
  uid: string;
  email: string | null;
  isAdmin: boolean;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function requireUser(req: NextApiRequest): Promise<AuthedUser> {
  const match = (req.headers.authorization || '').match(/^Bearer (.+)$/);
  if (!match) throw new HttpError(401, 'Missing auth token');

  // Outside the try: a missing Admin config is a server error, not a bad token.
  const auth = adminAuth();
  let decoded;
  try {
    decoded = await auth.verifyIdToken(match[1]);
  } catch {
    throw new HttpError(401, 'Invalid or expired auth token');
  }

  const email = decoded.email ?? null;
  return {
    uid: decoded.uid,
    email,
    // Only trust the email for admin checks if Firebase has verified it.
    isAdmin: decoded.email_verified === true && isUserAdmin(email),
  };
}

export async function requireAdmin(req: NextApiRequest): Promise<AuthedUser> {
  const user = await requireUser(req);
  if (!user.isAdmin) throw new HttpError(403, 'Admin access required');
  return user;
}

export function requireMethod(req: NextApiRequest, method: string) {
  if (req.method !== method) throw new HttpError(405, 'Method not allowed');
}

export function sendError(res: NextApiResponse, error: unknown) {
  if (error instanceof HttpError) {
    return res.status(error.status).json({ error: error.message });
  }
  console.error('API error:', error);
  return res.status(500).json({ error: 'Internal server error' });
}
