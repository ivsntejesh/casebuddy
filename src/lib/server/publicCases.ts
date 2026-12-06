// Case data that is safe to show to signed-out visitors (landing page and public /case/[id] pages).
// Only the question itself and two counts are returned: never answers, feedback or ideal solutions.
import { adminDb } from './firebaseAdmin';

const AI_USER_ID = 'ai-assistant';

export interface PublicCase {
  id: string;
  title: string;
  description: string;
  type: 'consulting' | 'product';
  difficulty: 'easy' | 'medium' | 'hard';
  /** Milliseconds since epoch (Firestore timestamps can't be passed as page props). */
  datePosted: number | null;
  isActive: boolean;
  /** Whether an ideal answer exists, so the locked tab is only shown when there is one. */
  hasIdeal: boolean;
  /** Answers from people (not the AI), for "N people have solved this". */
  communityCount: number;
}

/** Link-preview tags for X, LinkedIn, WhatsApp etc. Rendered in _app outside the auth gate. */
export interface PageMeta {
  title: string;
  description: string;
  url: string;
  image: string;
}

async function toPublicCase(id: string, data: FirebaseFirestore.DocumentData): Promise<PublicCase> {
  const answers = adminDb().collection('answers').where('questionId', '==', id);
  const [total, ai] = await Promise.all([
    answers.count().get(),
    answers.where('userId', '==', AI_USER_ID).count().get(),
  ]);
  const posted = data.datePosted?.toMillis?.() ?? null;
  return {
    id,
    title: String(data.title ?? ''),
    description: String(data.description ?? ''),
    type: data.type === 'product' ? 'product' : 'consulting',
    difficulty: ['easy', 'medium', 'hard'].includes(data.difficulty) ? data.difficulty : 'medium',
    datePosted: posted,
    isActive: !!data.isActive,
    hasIdeal: ai.data().count > 0,
    communityCount: total.data().count - ai.data().count,
  };
}

export async function getPublicCase(id: string): Promise<PublicCase | null> {
  const snap = await adminDb().collection('questions').doc(id).get();
  return snap.exists ? toPublicCase(snap.id, snap.data()!) : null;
}

/** Every case id, so all case pages are built during deploy instead of on first visit. */
export async function getAllCaseIds(): Promise<string[]> {
  const snap = await adminDb().collection('questions').select().get();
  return snap.docs.map((d) => d.id);
}

export async function getTodaysPublicCase(): Promise<PublicCase | null> {
  const snap = await adminDb().collection('questions').where('isActive', '==', true).limit(1).get();
  return snap.empty ? null : toPublicCase(snap.docs[0].id, snap.docs[0].data());
}

/** Public site address for absolute link-preview URLs (pages are pre-rendered, so there's no request to read it from). */
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : 'https://casebuddy-kappa.vercel.app');

/**
 * Public pages are pre-rendered and cached by Vercel, then refreshed in the background at most this
 * often (seconds). Clicks inside the app then load a cached copy instead of waiting on the database.
 */
export const PUBLIC_PAGE_REVALIDATE = 60;

export function caseOgImage(origin: string, c: PublicCase): string {
  const params = new URLSearchParams({
    title: c.title,
    description: c.description.slice(0, 320),
    type: c.type,
    difficulty: c.difficulty,
  });
  return `${origin}/api/og?${params.toString()}`;
}
