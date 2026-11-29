// POST /api/ai/case-analysis  { questionId }   (admin only)
// Generates the "AI Expert Analysis" answer for a case and stores it in `answers`.
import type { NextApiRequest, NextApiResponse } from 'next';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from '../../../lib/server/firebaseAdmin';
import { requireAdmin, requireMethod, sendError, HttpError } from '../../../lib/server/apiAuth';
import { generateCaseAnalysis } from '../../../lib/server/gemini';

const AI_USER_ID = 'ai-assistant';

// Vercel: allow time for AI generation incl. retry/fallback (default limit is lower).
export const config = { maxDuration: 60 };

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    requireMethod(req, 'POST');
    await requireAdmin(req);

    const { questionId } = req.body ?? {};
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
    if (!existing.empty) throw new HttpError(409, 'An AI answer already exists for this question');

    let content: string;
    try {
      content = await generateCaseAnalysis(question.title, question.description, question.type, question.difficulty);
    } catch (err) {
      throw new HttpError(502, err instanceof Error ? err.message : 'Failed to generate AI analysis');
    }

    const data = {
      questionId,
      userId: AI_USER_ID,
      userDisplayName: 'AI Assistant',
      content,
      upvotes: 0,
      upvotedBy: [] as string[],
      isAIGenerated: true,
    };
    const ref = await db.collection('answers').add({ ...data, createdAt: FieldValue.serverTimestamp() });

    return res.status(200).json({ answer: { id: ref.id, ...data, createdAt: new Date().toISOString() } });
  } catch (error) {
    return sendError(res, error);
  }
}
