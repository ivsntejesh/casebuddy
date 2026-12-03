// POST /api/ai/feedback  { answerId }
// Generates AI feedback on the caller's own answer. Enforces the daily limit server-side.
// If stored feedback is incomplete (an old, cut-off response), it is regenerated for free.
import type { NextApiRequest, NextApiResponse } from 'next';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from '../../../lib/server/firebaseAdmin';
import { requireMethod, requireUser, sendError, HttpError } from '../../../lib/server/apiAuth';
import { generateAnswerFeedback, feedbackToMarkdown } from '../../../lib/server/ai';
import { isFeedbackComplete } from '../../../lib/feedbackParser';
import { usageContext } from '../../../lib/server/usage';

const DAILY_LIMIT = 3;
const MIN_ANSWER_LENGTH = 50;

const toIso = (ts: any) => (ts?.toDate ? ts.toDate().toISOString() : ts ?? null);

// Vercel: allow time for AI generation incl. retry/fallback (default limit is lower).
export const config = { maxDuration: 60 };

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    requireMethod(req, 'POST');
    const user = await requireUser(req);

    const { answerId } = req.body ?? {};
    if (!answerId || typeof answerId !== 'string') throw new HttpError(400, 'answerId is required');

    const db = adminDb();

    // The answer text and question come from the database, not the request,
    // so this endpoint can't be used as a free general-purpose AI proxy.
    const answerSnap = await db.collection('answers').doc(answerId).get();
    if (!answerSnap.exists) throw new HttpError(404, 'Answer not found');
    const answer = answerSnap.data()!;
    if (answer.userId !== user.uid) throw new HttpError(403, 'You can only request feedback on your own answer');

    const existing = await db.collection('aiFeedback').where('answerId', '==', answerId).limit(1).get();
    const existingDoc = existing.empty ? null : existing.docs[0];

    // Complete feedback already exists: return it without spending a request.
    if (existingDoc && isFeedbackComplete(existingDoc.data().feedback ?? {})) {
      const data = existingDoc.data();
      return res.status(200).json({
        feedback: { id: existingDoc.id, ...data, generatedAt: toIso(data.generatedAt), createdAt: toIso(data.createdAt) },
      });
    }

    const content: string = answer.content || '';
    if (content.trim().length < MIN_ANSWER_LENGTH) {
      throw new HttpError(
        400,
        `Your answer is too short. Please provide a detailed response (at least ${MIN_ANSWER_LENGTH} characters) for meaningful AI feedback.`
      );
    }

    const questionSnap = await db.collection('questions').doc(answer.questionId).get();
    if (!questionSnap.exists) throw new HttpError(404, 'Question not found');
    const question = questionSnap.data()!;

    // Repairing broken feedback is on us; only brand-new feedback uses a daily request.
    const charge = !user.isAdmin && !existingDoc;

    // Reserve a slot atomically before calling the model (UTC day, matching the client's read).
    const today = new Date().toISOString().split('T')[0];
    const limitRef = db.collection('dailyLimits').doc(`${user.uid}_${today}`);
    let remaining: number | null = null;
    if (charge) {
      remaining = await db.runTransaction(async (tx) => {
        const snap = await tx.get(limitRef);
        const used = snap.exists ? snap.data()!.requestCount || 0 : 0;
        if (used >= DAILY_LIMIT) {
          throw new HttpError(
            429,
            `You've reached your daily limit of ${DAILY_LIMIT} AI reviews. It resets at midnight UTC.`
          );
        }
        tx.set(
          limitRef,
          { userId: user.uid, date: today, requestCount: used + 1, lastRequestAt: FieldValue.serverTimestamp() },
          { merge: true }
        );
        return DAILY_LIMIT - (used + 1);
      });
    }

    let generated;
    try {
      generated = await generateAnswerFeedback(question.title, question.description, content, { usage: usageContext(user) });
    } catch (err) {
      // Don't charge the user for our failure.
      if (charge) await limitRef.update({ requestCount: FieldValue.increment(-1) }).catch(() => {});
      throw new HttpError(502, err instanceof Error ? err.message : 'Failed to generate feedback');
    }

    const buckets = generated.value;
    const feedback = { content: feedbackToMarkdown(buckets), ...buckets };
    const record = {
      answerId,
      userId: user.uid,
      questionId: answer.questionId,
      questionTitle: question.title,
      userAnswer: content,
      feedback,
      // Which model wrote it, so ratings can be compared by model.
      aiProvider: generated.provider,
      aiModel: generated.model,
      generatedAt: FieldValue.serverTimestamp(),
    };

    let id: string;
    if (existingDoc) {
      // Keep original createdAt; a rating of the old text no longer applies.
      await existingDoc.ref.update({ ...record, rating: FieldValue.delete(), ratedAt: FieldValue.delete() });
      id = existingDoc.id;
    } else {
      id = (await db.collection('aiFeedback').add({ ...record, createdAt: FieldValue.serverTimestamp() })).id;
    }

    const now = new Date().toISOString();
    return res.status(200).json({
      remaining,
      regenerated: !!existingDoc,
      feedback: { id, ...record, generatedAt: now, createdAt: existingDoc ? toIso(existingDoc.data().createdAt) : now },
    });
  } catch (error) {
    return sendError(res, error);
  }
}
