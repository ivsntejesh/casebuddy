// GET /api/vectordb-health   (admin only)
import type { NextApiRequest, NextApiResponse } from 'next';
import { Pinecone } from '@pinecone-database/pinecone';
import { requireAdmin, requireMethod, sendError } from '../../lib/server/apiAuth';

const pinecone = new Pinecone({ apiKey: process.env.PINECONE_API_KEY! });

const INDEX_NAME = 'casebuddy-cases';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    requireMethod(req, 'GET');
    await requireAdmin(req);

    const stats = await pinecone.Index(INDEX_NAME).describeIndexStats();
    return res.status(200).json({
      healthy: true,
      stats: { totalVectorCount: stats.totalRecordCount, dimension: stats.dimension },
    });
  } catch (error) {
    return sendError(res, error);
  }
}
