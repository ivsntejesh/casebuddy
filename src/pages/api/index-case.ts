// POST /api/index-case  { questionId }   (admin only)
// Embeds a case and upserts it into Pinecone for "similar cases".
import type { NextApiRequest, NextApiResponse } from 'next';
import { adminDb } from '../../lib/server/firebaseAdmin';
import { requireAdmin, requireMethod, sendError, HttpError } from '../../lib/server/apiAuth';
import { embed, getPineconeIndex } from '../../lib/server/vectorClients';
import { usageContext } from '../../lib/server/usage';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    requireMethod(req, 'POST');
    const user = await requireAdmin(req);

    const { questionId } = req.body ?? {};
    if (!questionId || typeof questionId !== 'string') throw new HttpError(400, 'questionId is required');

    // Index what's actually stored, not whatever the request body claims.
    const snap = await adminDb().collection('questions').doc(questionId).get();
    if (!snap.exists) throw new HttpError(404, 'Question not found');
    const { title, description, type, difficulty } = snap.data()!;

    await getPineconeIndex().upsert([
      {
        id: questionId,
        values: await embed(`${title}\n\n${description}`, { usage: usageContext(user), feature: 'index-case' }),
        metadata: {
          questionId,
          title,
          description: String(description).substring(0, 500),
          type,
          difficulty,
        },
      },
    ]);

    return res.status(200).json({ success: true, message: `Indexed case: ${title}` });
  } catch (error) {
    return sendError(res, error);
  }
}
