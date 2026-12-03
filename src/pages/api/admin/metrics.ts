// GET /api/admin/metrics?days=30   (admin only)
// Everything the admin dashboard shows: AI usage, spend, reliability, ratings, platform activity.
// Aggregated here on each load; fine at CaseBuddy's volume (reads are capped below).
import type { NextApiRequest, NextApiResponse } from 'next';
import { Timestamp } from 'firebase-admin/firestore';
import { adminDb } from '../../../lib/server/firebaseAdmin';
import { requireAdmin, requireMethod, sendError } from '../../../lib/server/apiAuth';
import { costOf } from '../../../lib/aiPricing';
import { loadPricing } from '../../../lib/server/pricingStore';
import type { AttemptLog } from '../../../lib/server/usage';
import type {
  DailyPoint,
  FeatureRow,
  Metrics,
  ModelRow,
  UserRow,
} from '../../../lib/metricsTypes';

const ALLOWED_DAYS = [7, 30, 90];
const MAX_DOCS = 20_000;
const AI_USER_ID = 'ai-assistant';
const DAILY_LIMIT = 3;

const dayOf = (d: Date) => d.toISOString().slice(0, 10);
const toDate = (ts: any): Date | null => (ts?.toDate ? ts.toDate() : null);

function percentile(sorted: number[], p: number): number | null {
  if (!sorted.length) return null;
  // Nearest-rank percentile.
  return sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)];
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    requireMethod(req, 'GET');
    await requireAdmin(req);

    const days = ALLOWED_DAYS.includes(Number(req.query.days)) ? Number(req.query.days) : 30;
    const now = new Date();
    const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - 1)));
    const sinceTs = Timestamp.fromDate(since);
    const db = adminDb();

    const [pricing, usageSnap, answersSnap, newUsersSnap, totalUsersAgg, limitsSnap, ratedSnap] =
      await Promise.all([
        loadPricing(),
        db.collection('aiUsage').where('createdAt', '>=', sinceTs).orderBy('createdAt', 'desc').limit(MAX_DOCS).get(),
        db.collection('answers').where('createdAt', '>=', sinceTs).limit(MAX_DOCS).get(),
        db.collection('users').where('createdAt', '>=', sinceTs).limit(MAX_DOCS).get(),
        db.collection('users').count().get(),
        db.collection('dailyLimits').where('date', '>=', dayOf(since)).limit(MAX_DOCS).get(),
        db.collection('aiFeedback').where('ratedAt', '>=', sinceTs).limit(MAX_DOCS).get(),
      ]);

    // One row per UTC day, oldest first.
    const daily = new Map<string, DailyPoint & { users: Set<string> }>();
    for (let i = 0; i < days; i++) {
      const day = dayOf(new Date(since.getTime() + i * 86_400_000));
      daily.set(day, {
        day,
        studentRequests: 0,
        adminRequests: 0,
        failures: 0,
        tokens: 0,
        cost: 0,
        listCost: 0,
        answers: 0,
        activeUsers: 0,
        signups: 0,
        limitHits: 0,
        users: new Set(),
      });
    }

    const byModel = new Map<string, ModelRow & { latencies: number[] }>();
    const byFeature = new Map<string, FeatureRow & { latencies: number[] }>();
    const byUser = new Map<string, UserRow>();
    const latencies: number[] = [];
    const unpriced = new Set<string>();
    const recentFailures: Metrics['recentFailures'] = [];
    const totals = {
      requests: 0,
      studentRequests: 0,
      adminRequests: 0,
      failures: 0,
      fallbacks: 0,
      inputTokens: 0,
      outputTokens: 0,
      reasoningTokens: 0,
      cost: 0,
      listCost: 0,
    };

    for (const doc of usageSnap.docs) {
      const u = doc.data();
      const attempts: AttemptLog[] = Array.isArray(u.attempts) ? u.attempts : [];
      const isAdmin = u.role === 'admin';

      // Cost: every attempt is billed, including failed ones that still produced tokens.
      let cost = 0;
      let listCost = 0;
      for (const a of attempts) {
        const key = `${a.provider}:${a.model}`;
        const c = costOf(pricing, a.provider, a.model, a.inputTokens || 0, a.outputTokens || 0);
        if (c.cost === null) {
          if ((a.inputTokens || 0) + (a.outputTokens || 0) > 0) unpriced.add(key);
        } else {
          cost += c.cost;
          listCost += c.listCost!;
        }
        let m = byModel.get(key);
        if (!m) {
          m = { provider: a.provider, model: a.model, calls: 0, failures: 0, served: 0, inputTokens: 0, outputTokens: 0, reasoningTokens: 0, cost: c.cost === null ? null : 0, listCost: c.listCost === null ? null : 0, p50LatencyMs: null, latencies: [] };
          byModel.set(key, m);
        }
        m.calls++;
        if (!a.ok) m.failures++;
        m.inputTokens += a.inputTokens || 0;
        m.outputTokens += a.outputTokens || 0;
        m.reasoningTokens += a.reasoningTokens || 0;
        if (m.cost !== null && c.cost !== null) m.cost += c.cost;
        if (m.listCost !== null && c.listCost !== null) m.listCost += c.listCost;
        if (a.ok) m.latencies.push(a.latencyMs || 0);
      }
      if (u.ok && u.provider) {
        const served = byModel.get(`${u.provider}:${u.model}`);
        if (served) served.served++;
      }

      const tokens = (u.inputTokens || 0) + (u.outputTokens || 0);
      totals.requests++;
      if (isAdmin) totals.adminRequests++;
      else totals.studentRequests++;
      if (!u.ok) totals.failures++;
      if (u.fallback) totals.fallbacks++;
      totals.inputTokens += u.inputTokens || 0;
      totals.outputTokens += u.outputTokens || 0;
      totals.reasoningTokens += u.reasoningTokens || 0;
      totals.cost += cost;
      totals.listCost += listCost;
      if (u.ok) latencies.push(u.latencyMs || 0);

      const d = daily.get(u.day);
      if (d) {
        if (isAdmin) d.adminRequests++;
        else d.studentRequests++;
        if (!u.ok) d.failures++;
        d.tokens += tokens;
        d.cost += cost;
        d.listCost += listCost;
        d.users.add(u.userId);
      }

      let f = byFeature.get(u.feature);
      if (!f) {
        f = { feature: u.feature, requests: 0, failures: 0, fallbacks: 0, tokens: 0, cost: 0, p50LatencyMs: null, p95LatencyMs: null, latencies: [] };
        byFeature.set(u.feature, f);
      }
      f.requests++;
      if (!u.ok) f.failures++;
      if (u.fallback) f.fallbacks++;
      f.tokens += tokens;
      f.cost += cost;
      if (u.ok) f.latencies.push(u.latencyMs || 0);

      let usr = byUser.get(u.userId);
      if (!usr) {
        usr = { userId: u.userId, name: u.userId, role: isAdmin ? 'admin' : 'student', requests: 0, failures: 0, tokens: 0, cost: 0 };
        byUser.set(u.userId, usr);
      }
      usr.requests++;
      if (!u.ok) usr.failures++;
      usr.tokens += tokens;
      usr.cost += cost;

      if (!u.ok && recentFailures.length < 15) {
        recentFailures.push({
          at: toDate(u.createdAt)?.toISOString() ?? null,
          feature: u.feature,
          role: u.role,
          error: u.error ?? null,
          attempts: attempts.map((a) => ({ model: a.model, error: a.error })),
        });
      }
    }

    // Platform activity.
    let studentAnswers = 0;
    for (const doc of answersSnap.docs) {
      const a = doc.data();
      if (a.userId === AI_USER_ID) continue;
      studentAnswers++;
      const created = toDate(a.createdAt);
      const d = created && daily.get(dayOf(created));
      if (d) {
        d.answers++;
        d.users.add(a.userId);
      }
    }
    for (const doc of newUsersSnap.docs) {
      const created = toDate(doc.data().createdAt);
      const d = created && daily.get(dayOf(created));
      if (d) d.signups++;
    }
    let limitHits = 0;
    for (const doc of limitsSnap.docs) {
      const l = doc.data();
      if ((l.requestCount || 0) >= DAILY_LIMIT) {
        limitHits++;
        const d = daily.get(l.date);
        if (d) d.limitHits++;
      }
    }

    // Student ratings of AI feedback, by the model that wrote it.
    const ratingsByModel = new Map<string, { provider: string; model: string; up: number; down: number }>();
    const recentDown: Metrics['ratings']['recentDown'] = [];
    const ratedDocs = ratedSnap.docs
      .map((doc) => ({ id: doc.id, ...doc.data() }) as any)
      .sort((a, b) => (toDate(b.ratedAt)?.getTime() ?? 0) - (toDate(a.ratedAt)?.getTime() ?? 0));
    for (const r of ratedDocs) {
      if (r.rating !== 1 && r.rating !== -1) continue;
      const key = `${r.aiProvider ?? 'unknown'}:${r.aiModel ?? 'unknown (before tracking)'}`;
      let m = ratingsByModel.get(key);
      if (!m) {
        m = { provider: r.aiProvider ?? 'unknown', model: r.aiModel ?? 'unknown (before tracking)', up: 0, down: 0 };
        ratingsByModel.set(key, m);
      }
      if (r.rating === 1) m.up++;
      else {
        m.down++;
        if (recentDown.length < 10) {
          recentDown.push({
            feedbackId: r.id,
            questionId: r.questionId ?? null,
            questionTitle: r.questionTitle ?? '',
            model: r.aiModel ?? null,
            ratedAt: toDate(r.ratedAt)?.toISOString() ?? null,
          });
        }
      }
    }

    // Names for the top users.
    const topUsers = Array.from(byUser.values()).sort((a, b) => b.requests - a.requests || b.tokens - a.tokens).slice(0, 10);
    if (topUsers.length) {
      const refs = topUsers.map((u) => db.collection('users').doc(u.userId));
      const userDocs = await db.getAll(...refs);
      userDocs.forEach((snap, i) => {
        const data = snap.data();
        if (data) topUsers[i].name = data.displayName || data.email || topUsers[i].userId;
      });
    }

    latencies.sort((a, b) => a - b);
    const sortedCopy = (xs: number[]) => xs.slice().sort((a, b) => a - b);

    const metrics: Metrics = {
      range: { days, from: dayOf(since), to: dayOf(now) },
      truncated: usageSnap.size >= MAX_DOCS,
      pricing,
      unpricedModels: Array.from(unpriced).sort(),
      totals: {
        ...totals,
        p50LatencyMs: percentile(latencies, 50),
        p95LatencyMs: percentile(latencies, 95),
      },
      daily: Array.from(daily.values()).map(({ users, ...d }) => ({ ...d, activeUsers: users.size })),
      byModel: Array.from(byModel.values())
        .map(({ latencies: lat, ...m }): ModelRow => ({ ...m, p50LatencyMs: percentile(sortedCopy(lat), 50) }))
        .sort((a, b) => b.calls - a.calls),
      byFeature: Array.from(byFeature.values())
        .map(({ latencies: lat, ...f }): FeatureRow => {
          const sorted = sortedCopy(lat);
          return { ...f, p50LatencyMs: percentile(sorted, 50), p95LatencyMs: percentile(sorted, 95) };
        })
        .sort((a, b) => b.requests - a.requests),
      topUsers,
      platform: {
        totalUsers: totalUsersAgg.data().count,
        newUsers: newUsersSnap.size,
        activeUsers: Array.from(daily.values()).reduce((all, d) => {
          d.users.forEach((u) => all.add(u));
          return all;
        }, new Set<string>()).size,
        studentAnswers,
        limitHits,
      },
      ratings: { byModel: Array.from(ratingsByModel.values()), recentDown },
      recentFailures,
    };

    return res.status(200).json(metrics);
  } catch (error) {
    return sendError(res, error);
  }
}
