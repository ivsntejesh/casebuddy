import { useEffect, useState } from 'react';
import type { PublicCase } from '../lib/server/publicCases';

/**
 * The public case for signed-out visitors. Uses the server-loaded case when the page came from a full
 * load; after an in-app click (`deferred`), fetches it in the browser instead.
 * `query` is "id=<caseId>" or "today=1". Only fetches when `enabled` (i.e. the visitor is signed out).
 */
export function usePublicCase(initial: PublicCase | null, deferred: boolean, query: string, enabled: boolean) {
  const [publicCase, setPublicCase] = useState<PublicCase | null>(initial);
  const [loading, setLoading] = useState(deferred && enabled);

  useEffect(() => {
    setPublicCase(initial);
    if (!deferred || !enabled) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetch(`/api/public-case?${query}`)
      .then((r) => (r.ok ? r.json() : { publicCase: null }))
      .then((data) => !cancelled && setPublicCase(data.publicCase ?? null))
      .catch(() => !cancelled && setPublicCase(null))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [initial, deferred, query, enabled]);

  return { publicCase, loading };
}
