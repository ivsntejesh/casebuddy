// POST /api/similar-cases  { questionId, topK? }   (signed-in users)
import type { NextApiRequest, NextApiResponse } from 'next';
import { Pinecone } from '@pinecone-database/pinecone';
import OpenAI from 'openai';
import { adminDb } from '../../lib/server/firebaseAdmin';
import { requireMethod, requireUser, sendError, HttpError } from '../../lib/server/apiAuth';

const pinecone = new Pinecone({ apiKey: process.env.PINECONE_API_KEY! });
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY! });

const INDEX_NAME = 'casebuddy-cases';
const MAX_TOP_K = 10;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    requireMethod(req, 'POST');
    await requireUser(req);

    const { questionId } = req.body ?? {};
    if (!questionId || typeof questionId !== 'string') throw new HttpError(400, 'questionId is required');
    const topK = Math.min(Math.max(Number(req.body.topK) || 5, 1), MAX_TOP_K);

    const index = pinecone.Index(INDEX_NAME);

    // Reuse the stored vector when the case is already indexed (no OpenAI call needed).
    const fetched = await index.fetch([questionId]).catch(() => null);
    let vector: number[] | undefined = fetched?.records?.[questionId]?.values;

    if (!vector) {
      const snap = await adminDb().collection('questions').doc(questionId).get();
      if (!snap.exists) throw new HttpError(404, 'Question not found');
      const { title, description } = snap.data()!;
      const embedding = await openai.embeddings.create({
        model: 'text-embedding-3-small',
        input: `${title}\n\n${description}`,
      });
      vector = embedding.data[0].embedding;
    }

    const queryResponse = await index.query({ vector, topK: topK + 1, includeMetadata: true });

    const similarCases = queryResponse.matches
      .filter((match: any) => match.id !== questionId)
      .slice(0, topK)
      .map((match: any) => ({
        questionId: match.metadata.questionId,
        title: match.metadata.title,
        description: match.metadata.description,
        type: match.metadata.type,
        difficulty: match.metadata.difficulty,
        similarity: match.score,
        totalAnswers: match.metadata.totalAnswers || 0,
        avgUpvotes: match.metadata.avgUpvotes || 0,
      }));

    return res.status(200).json({ similarCases });
  } catch (error) {
    return sendError(res, error);
  }
}
