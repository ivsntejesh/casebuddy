// Case data that is safe to show to signed-out visitors (landing page and public /case/[id] pages).
// Only the question itself and two counts are returned: never answers, feedback or ideal solutions.
import type { GetServerSidePropsContext } from 'next';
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

export async function getTodaysPublicCase(): Promise<PublicCase | null> {
  const snap = await adminDb().collection('questions').where('isActive', '==', true).limit(1).get();
  return snap.empty ? null : toPublicCase(snap.docs[0].id, snap.docs[0].data());
}

/** https://host of the current request, for absolute link-preview URLs. */
export function siteOrigin(ctx: GetServerSidePropsContext): string {
  const host = ctx.req.headers['x-forwarded-host'] || ctx.req.headers.host || 'casebuddy-kappa.vercel.app';
  const proto = ctx.req.headers['x-forwarded-proto'] || (String(host).startsWith('localhost') ? 'http' : 'https');
  return `${String(proto).split(',')[0]}://${String(host).split(',')[0]}`;
}

/**
 * True for in-app clicks (Next fetches /_next/data/... JSON), false for a full page load.
 * In-app clicks skip the database reads so pages switch instantly: signed-in users load the case
 * in the browser anyway, and link previews only matter on full loads.
 */
export function isClientNavigation(ctx: GetServerSidePropsContext): boolean {
  return ctx.req.headers['x-nextjs-data'] === '1' || (ctx.req.url ?? '').startsWith('/_next/data/');
}

/** Same content for every visitor, so the CDN can cache it briefly. */
export function cachePublicPage(ctx: GetServerSidePropsContext) {
  ctx.res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
}

export function caseOgImage(origin: string, c: PublicCase): string {
  const params = new URLSearchParams({
    title: c.title,
    description: c.description.slice(0, 320),
    type: c.type,
    difficulty: c.difficulty,
  });
  return `${origin}/api/og?${params.toString()}`;
}
