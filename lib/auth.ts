import { timingSafeEqual } from 'crypto';
import { getAdminClient } from './supabaseAdmin';

type AuthResult =
  | { ok: true; who: string }
  | { ok: false; status: number; error: string };

function safeEqual(a: string, b: string) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function bearerToken(request: Request) {
  const header = request.headers.get('authorization') || '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
}

/** True when the request carries the CRON_SECRET (used by the GitHub workflow). */
export function isCronRequest(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const token = bearerToken(request);
  return token !== '' && safeEqual(token, secret);
}

/**
 * Checks that the request comes from a logged-in Supabase user whose email is
 * listed in the ADMIN_EMAILS environment variable (comma separated).
 */
export async function checkAdmin(request: Request): Promise<AuthResult> {
  const allowed = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  if (allowed.length === 0) {
    return { ok: false, status: 500, error: 'ADMIN_EMAILS is not configured on the server.' };
  }

  const token = bearerToken(request);
  if (!token) return { ok: false, status: 401, error: 'Not logged in.' };

  const { data, error } = await getAdminClient().auth.getUser(token);
  const email = data?.user?.email?.toLowerCase();

  if (error || !email) return { ok: false, status: 401, error: 'Invalid or expired session. Log in again.' };
  if (!allowed.includes(email)) return { ok: false, status: 403, error: 'This account is not an admin.' };

  return { ok: true, who: email };
}
