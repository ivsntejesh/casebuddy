// GET /api/public-case?id=<caseId>  or  /api/public-case?today=1
// The same visitor-safe case data the pages load on the server (question + counts, never answers),
// for signed-out visitors who reach a public page by an in-app click instead of a full page load.
import type { NextApiRequest, NextApiResponse } from 'next';
import { getPublicCase, getTodaysPublicCase } from '../../lib/server/publicCases';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const id = typeof req.query.id === 'string' ? req.query.id : '';
  const today = req.query.today === '1';
  if (!today && !/^[A-Za-z0-9_-]{1,64}$/.test(id)) return res.status(400).json({ error: 'Invalid case id' });

  try {
    const publicCase = today ? await getTodaysPublicCase() : await getPublicCase(id);
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    return res.status(200).json({ publicCase });
  } catch (error) {
    console.error('public-case error:', error);
    return res.status(500).json({ error: 'Could not load the case' });
  }
}
