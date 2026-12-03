// GET  /api/admin/pricing            (admin only) current AI prices
// POST /api/admin/pricing  { models, freeProviders }   (admin only) replace them
import type { NextApiRequest, NextApiResponse } from 'next';
import { requireAdmin, sendError, HttpError } from '../../../lib/server/apiAuth';
import { loadPricing, savePricing } from '../../../lib/server/pricingStore';
import { parsePricing } from '../../../lib/aiPricing';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await requireAdmin(req);
    if (req.method === 'GET') return res.status(200).json({ pricing: await loadPricing() });
    if (req.method !== 'POST') throw new HttpError(405, 'Method not allowed');

    let pricing;
    try {
      pricing = parsePricing(req.body);
    } catch (err) {
      throw new HttpError(400, err instanceof Error ? err.message : 'Invalid pricing');
    }
    await savePricing(pricing, user.email ?? user.uid);
    return res.status(200).json({ pricing: await loadPricing() });
  } catch (error) {
    return sendError(res, error);
  }
}
