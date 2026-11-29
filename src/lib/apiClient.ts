// Calls our own /api routes with the signed-in user's Firebase ID token.
import { auth } from './firebase';

export async function authedFetch<T = any>(
  path: string,
  options: { method?: 'GET' | 'POST'; body?: unknown } = {}
): Promise<T> {
  const user = auth.currentUser;
  if (!user) throw new Error('You must be signed in');

  const token = await user.getIdToken();
  const response = await fetch(path, {
    method: options.method ?? 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data as T;
}
