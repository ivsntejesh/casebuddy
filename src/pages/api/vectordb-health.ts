// GET /api/vectordb-health   (admin only)
import type { NextApiRequest, NextApiResponse } from 'next';
import { requireAdmin, requireMethod, sendError } from '../../lib/server/apiAuth';
import { getPineconeIndex } from '../../lib/server/vectorClients';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    requireMethod(req, 'GET');
    await requireAdmin(req);

    const stats = await getPineconeIndex().describeIndexStats();
    return res.status(200).json({
      healthy: true,
      stats: { totalVectorCount: stats.totalRecordCount, dimension: stats.dimension },
    });
  } catch (error) {
    return sendError(res, error);
  }
}
