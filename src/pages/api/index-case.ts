// POST /api/index-case  { questionId }   (admin only)
// Embeds a case and upserts it into Pinecone for "similar cases".
import type { NextApiRequest, NextApiResponse } from 'next';
import { Pinecone } from '@pinecone-database/pinecone';
import OpenAI from 'openai';
import { adminDb } from '../../lib/server/firebaseAdmin';
import { requireAdmin, requireMethod, sendError, HttpError } from '../../lib/server/apiAuth';

const pinecone = new Pinecone({ apiKey: process.env.PINECONE_API_KEY! });
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY! });

const INDEX_NAME = 'casebuddy-cases';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    requireMethod(req, 'POST');
    await requireAdmin(req);

    const { questionId } = req.body ?? {};
    if (!questionId || typeof questionId !== 'string') throw new HttpError(400, 'questionId is required');

    // Index what's actually stored, not whatever the request body claims.
    const snap = await adminDb().collection('questions').doc(questionId).get();
    if (!snap.exists) throw new HttpError(404, 'Question not found');
    const { title, description, type, difficulty } = snap.data()!;

    const embeddingResponse = await openai.embeddings.create({
      model: 'text-embedding-3-small',
      input: `${title}\n\n${description}`,
    });

    await pinecone.Index(INDEX_NAME).upsert([
      {
        id: questionId,
        values: embeddingResponse.data[0].embedding,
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
