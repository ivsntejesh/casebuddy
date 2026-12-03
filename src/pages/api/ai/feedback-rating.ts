// POST /api/ai/feedback-rating  { feedbackId, rating: 1 | -1 | 0 }
// A student rates the AI feedback on their own answer (👍 = 1, 👎 = -1, 0 clears it).
// Ratings feed the admin dashboard, split by the model that wrote the feedback.
import type { NextApiRequest, NextApiResponse } from 'next';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from '../../../lib/server/firebaseAdmin';
import { requireMethod, requireUser, sendError, HttpError } from '../../../lib/server/apiAuth';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    requireMethod(req, 'POST');
    const user = await requireUser(req);

    const { feedbackId, rating } = req.body ?? {};
    if (!feedbackId || typeof feedbackId !== 'string') throw new HttpError(400, 'feedbackId is required');
    if (![1, -1, 0].includes(rating)) throw new HttpError(400, 'rating must be 1, -1 or 0');

    const ref = adminDb().collection('aiFeedback').doc(feedbackId);
    const snap = await ref.get();
    if (!snap.exists) throw new HttpError(404, 'Feedback not found');
    if (snap.data()!.userId !== user.uid) throw new HttpError(403, 'You can only rate feedback on your own answer');

    await ref.update(
      rating === 0
        ? { rating: FieldValue.delete(), ratedAt: FieldValue.delete() }
        : { rating, ratedAt: FieldValue.serverTimestamp() }
    );
    return res.status(200).json({ rating: rating === 0 ? null : rating });
  } catch (error) {
    return sendError(res, error);
  }
}
