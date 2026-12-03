// Server-only: one `aiUsage` record per AI request (feedback, ideal solution, embeddings).
// Read only by the admin metrics API; Firestore rules keep the collection closed to clients.
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from './firebaseAdmin';
import type { AiProvider } from '../aiPricing';

export type AiFeature = 'feedback' | 'ideal-solution' | 'similar-cases' | 'index-case';

/** Who the request is for. Pass it to an AI call to have the call logged. */
export interface UsageContext {
  userId: string;
  role: 'admin' | 'student';
}

export const usageContext = (user: { uid: string; isAdmin: boolean }): UsageContext => ({
  userId: user.uid,
  role: user.isAdmin ? 'admin' : 'student',
});

export interface TokenUsage {
  inputTokens: number;
  /** Includes reasoning tokens: both providers bill them as output. */
  outputTokens: number;
  reasoningTokens: number;
}

export const NO_TOKENS: TokenUsage = { inputTokens: 0, outputTokens: 0, reasoningTokens: 0 };

/** One call to one model. A request can take several (retries, fallbacks). */
export interface AttemptLog extends TokenUsage {
  provider: AiProvider;
  model: string;
  ok: boolean;
  /** Why it failed, e.g. "HTTP 503" or "TimeoutError". Null when ok. */
  error: string | null;
  latencyMs: number;
}

export interface UsageRecord {
  feature: AiFeature;
  ok: boolean;
  /** User-facing error when every attempt failed. */
  error: string | null;
  attempts: AttemptLog[];
  latencyMs: number;
}

/** Writes the record. Never throws: logging must not break the feature it measures. */
export async function recordUsage(ctx: UsageContext | undefined, record: UsageRecord): Promise<void> {
  if (!ctx) return; // e.g. the eval script: not real usage
  const served = record.ok ? record.attempts[record.attempts.length - 1] : null;
  const sum = (key: keyof TokenUsage) => record.attempts.reduce((n, a) => n + (a[key] || 0), 0);
  try {
    await adminDb()
      .collection('aiUsage')
      .add({
        createdAt: FieldValue.serverTimestamp(),
        day: new Date().toISOString().slice(0, 10), // UTC, matching the daily limit
        feature: record.feature,
        userId: ctx.userId,
        role: ctx.role,
        ok: record.ok,
        error: record.error,
        provider: served?.provider ?? null,
        model: served?.model ?? null,
        // Answered, but not by the first model tried.
        fallback: record.ok && record.attempts.length > 1,
        attempts: record.attempts,
        inputTokens: sum('inputTokens'),
        outputTokens: sum('outputTokens'),
        reasoningTokens: sum('reasoningTokens'),
        latencyMs: Math.round(record.latencyMs),
      });
  } catch (err) {
    console.error('aiUsage: failed to record usage', err);
  }
}
