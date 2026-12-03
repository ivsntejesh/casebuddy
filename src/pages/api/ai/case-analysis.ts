// POST /api/ai/case-analysis  { questionId, regenerate? }   (admin only)
// Generates the ideal solution for a case and stores it in `answers` as the AI answer.
// With regenerate: true, an existing AI answer is replaced in place.
import type { NextApiRequest, NextApiResponse } from 'next';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from '../../../lib/server/firebaseAdmin';
import { requireAdmin, requireMethod, sendError, HttpError } from '../../../lib/server/apiAuth';
import { generateIdealSolution, IDEAL_SOLUTION_FORMAT } from '../../../lib/server/ai';
import { usageContext } from '../../../lib/server/usage';

const AI_USER_ID = 'ai-assistant';

// Vercel: allow time for AI generation incl. retry/fallback (default limit is lower).
export const config = { maxDuration: 60 };

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    requireMethod(req, 'POST');
    const user = await requireAdmin(req);

    const { questionId, regenerate } = req.body ?? {};
    if (!questionId || typeof questionId !== 'string') throw new HttpError(400, 'questionId is required');

    const db = adminDb();
    const questionSnap = await db.collection('questions').doc(questionId).get();
    if (!questionSnap.exists) throw new HttpError(404, 'Question not found');
    const question = questionSnap.data()!;

    const existing = await db
      .collection('answers')
      .where('questionId', '==', questionId)
      .where('userId', '==', AI_USER_ID)
      .limit(1)
      .get();
    const existingDoc = existing.empty ? null : existing.docs[0];
    if (existingDoc && regenerate !== true) {
      throw new HttpError(409, 'An AI solution already exists for this question');
    }

    let generated;
    try {
      generated = await generateIdealSolution(question.title, question.description, question.type, question.difficulty, {
        usage: usageContext(user),
      });
    } catch (err) {
      throw new HttpError(502, err instanceof Error ? err.message : 'Failed to generate the ideal solution');
    }

    const data = {
      questionId,
      userId: AI_USER_ID,
      userDisplayName: 'AI Assistant',
      content: generated.value,
      // Which model wrote it, for the admin dashboard.
      aiProvider: generated.provider,
      aiModel: generated.model,
      // New content: votes on the old text no longer apply.
      upvotes: 0,
      upvotedBy: [] as string[],
      isAIGenerated: true,
      solutionFormat: IDEAL_SOLUTION_FORMAT,
    };

    let id: string;
    if (existingDoc) {
      await existingDoc.ref.update({ ...data, regeneratedAt: FieldValue.serverTimestamp() });
      id = existingDoc.id;
    } else {
      id = (await db.collection('answers').add({ ...data, createdAt: FieldValue.serverTimestamp() })).id;
    }

    const createdAt = existingDoc?.data().createdAt?.toDate?.().toISOString() ?? new Date().toISOString();
    return res.status(200).json({ answer: { id, ...data, createdAt } });
  } catch (error) {
    return sendError(res, error);
  }
}
