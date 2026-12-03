// Shape of GET /api/admin/metrics, shared by the route and the admin dashboard.
import type { AiPricing } from './aiPricing';

export interface DailyPoint {
  day: string; // YYYY-MM-DD (UTC)
  studentRequests: number;
  adminRequests: number;
  failures: number;
  tokens: number;
  /** USD actually paid (free-tier usage is $0). Unpriced models are left out. */
  cost: number;
  /** USD at list price, ignoring free tiers. */
  listCost: number;
  /** Answers submitted by students (AI answers excluded). */
  answers: number;
  /** Distinct users who submitted an answer or used AI that day. */
  activeUsers: number;
  signups: number;
  /** Students who used all their daily AI reviews. */
  limitHits: number;
}

export interface ModelRow {
  provider: string;
  model: string;
  /** Attempts sent to this model, including retries and failures. */
  calls: number;
  failures: number;
  /** Requests this model answered in the end. */
  served: number;
  inputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  /** Null when the model has no price yet. */
  cost: number | null;
  listCost: number | null;
  p50LatencyMs: number | null;
}

export interface FeatureRow {
  feature: string;
  requests: number;
  failures: number;
  fallbacks: number;
  tokens: number;
  cost: number;
  p50LatencyMs: number | null;
  p95LatencyMs: number | null;
}

export interface UserRow {
  userId: string;
  name: string;
  role: 'admin' | 'student';
  requests: number;
  failures: number;
  tokens: number;
  cost: number;
}

export interface Metrics {
  range: { days: number; from: string; to: string };
  /** True if the range had more usage records than one load reads; totals are then partial. */
  truncated: boolean;
  pricing: AiPricing;
  /** "provider:model" keys that used tokens but have no price, so spend is understated. */
  unpricedModels: string[];
  totals: {
    requests: number;
    studentRequests: number;
    adminRequests: number;
    failures: number;
    /** Answered, but not by the first model tried. */
    fallbacks: number;
    inputTokens: number;
    outputTokens: number;
    reasoningTokens: number;
    cost: number;
    listCost: number;
    p50LatencyMs: number | null;
    p95LatencyMs: number | null;
  };
  daily: DailyPoint[];
  byModel: ModelRow[];
  byFeature: FeatureRow[];
  topUsers: UserRow[];
  platform: {
    totalUsers: number;
    newUsers: number;
    /** Distinct users who submitted an answer or used AI during the range. */
    activeUsers: number;
    studentAnswers: number;
    limitHits: number;
  };
  ratings: {
    byModel: { provider: string; model: string; up: number; down: number }[];
    recentDown: { feedbackId: string; questionId: string | null; questionTitle: string; model: string | null; ratedAt: string | null }[];
  };
  recentFailures: {
    at: string | null;
    feature: string;
    role: string;
    error: string | null;
    attempts: { model: string; error: string | null }[];
  }[];
}
