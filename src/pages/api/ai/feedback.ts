// POST /api/ai/feedback  { answerId }
// Generates AI feedback on the caller's own answer. Enforces the daily limit server-side.
import type { NextApiRequest, NextApiResponse } from 'next';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from '../../../lib/server/firebaseAdmin';
import { requireMethod, requireUser, sendError, HttpError } from '../../../lib/server/apiAuth';
import { generateAnswerFeedback } from '../../../lib/server/gemini';
import { parseFeedbackContent } from '../../../lib/feedbackParser';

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

    // Already generated? Return it without spending a request.
    const existing = await db.collection('aiFeedback').where('answerId', '==', answerId).limit(1).get();
    if (!existing.empty) {
      const doc = existing.docs[0];
      const data = doc.data();
      return res.status(200).json({
        feedback: { id: doc.id, ...data, generatedAt: toIso(data.generatedAt), createdAt: toIso(data.createdAt) },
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

    // Reserve a slot atomically before calling the model (UTC day, matching the client's read).
    const today = new Date().toISOString().split('T')[0];
    const limitRef = db.collection('dailyLimits').doc(`${user.uid}_${today}`);
    let remaining = 999;
    if (!user.isAdmin) {
      remaining = await db.runTransaction(async (tx) => {
        const snap = await tx.get(limitRef);
        const used = snap.exists ? snap.data()!.requestCount || 0 : 0;
        if (used >= DAILY_LIMIT) {
          throw new HttpError(
            429,
            `You've reached your daily limit of ${DAILY_LIMIT} AI feedback requests. Limit resets at midnight UTC.`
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

    let feedbackText: string;
    try {
      feedbackText = await generateAnswerFeedback(question.title, question.description, content);
    } catch (err) {
      // Don't charge the user for our failure.
      if (!user.isAdmin) await limitRef.update({ requestCount: FieldValue.increment(-1) }).catch(() => {});
      throw new HttpError(502, err instanceof Error ? err.message : 'Failed to generate feedback');
    }

    const feedback = { content: feedbackText, ...parseFeedbackContent(feedbackText) };
    const ref = await db.collection('aiFeedback').add({
      answerId,
      userId: user.uid,
      questionId: answer.questionId,
      questionTitle: question.title,
      userAnswer: content,
      feedback,
      generatedAt: FieldValue.serverTimestamp(),
      createdAt: FieldValue.serverTimestamp(),
    });

    const now = new Date().toISOString();
    return res.status(200).json({
      remaining,
      feedback: {
        id: ref.id,
        answerId,
        userId: user.uid,
        questionId: answer.questionId,
        questionTitle: question.title,
        userAnswer: content,
        feedback,
        generatedAt: now,
        createdAt: now,
      },
    });
  } catch (error) {
    return sendError(res, error);
  }
}
