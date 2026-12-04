import { NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { checkAdmin } from '../../../lib/auth';
import { getAdminClient } from '../../../lib/supabaseAdmin';
import { processQueue } from '../../../lib/emailQueue';

export const runtime = 'nodejs';
export const maxDuration = 120;

const MAX_RECORDS_PER_CALL = 1000;
const isValidEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

type Incoming = { name?: unknown; registration?: unknown; email?: unknown };

/**
 * Admin-only. Adds attendees (one from the manual form, or many from a sheet).
 * Body: { records: [{ name, registration, email }], sendNow?: boolean }
 */
export async function POST(request: Request) {
  const auth = await checkAdmin(request);
  if (!auth.ok) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const records: Incoming[] = Array.isArray(body?.records) ? body.records : [];

    if (records.length === 0) {
      return NextResponse.json({ success: false, error: 'No records provided.' }, { status: 400 });
    }
    if (records.length > MAX_RECORDS_PER_CALL) {
      return NextResponse.json(
        { success: false, error: `Send at most ${MAX_RECORDS_PER_CALL} records per request.` },
        { status: 400 }
      );
    }

    // Clean + dedupe inside this request. Registration is always UPPERCASE.
    const byReg = new Map<string, { registration: string; name: string; email: string | null }>();
    let invalid = 0;

    for (const r of records) {
      const registration = String(r.registration ?? '').trim().toUpperCase();
      if (!registration || registration.length > 40) {
        invalid++;
        continue;
      }
      if (byReg.has(registration)) continue;

      const rawEmail = String(r.email ?? '').trim();
      const email =
        rawEmail && rawEmail.toLowerCase() !== 'null' && isValidEmail(rawEmail)
          ? rawEmail
          : null;

      byReg.set(registration, {
        registration,
        name: String(r.name ?? '').trim() || 'Attendee',
        email,
      });
    }

    const rows = [...byReg.values()].map((r) => ({
      ...r,
      hash_string: randomUUID(), // unguessable ticket secret
      is_scanned: false,
      scan_timestamp: null,
      email_sent: false,
      email_timestamp: null,
    }));

    if (rows.length === 0) {
      return NextResponse.json({ success: false, error: 'No valid registration numbers found.', invalid }, { status: 400 });
    }

    // ignoreDuplicates: rows whose registration already exists are skipped,
    // and only the newly inserted rows come back.
    const { data: inserted, error } = await getAdminClient()
      .from('attendees')
      .upsert(rows, { onConflict: 'registration', ignoreDuplicates: true })
      .select('registration, email');

    if (error) {
      console.error('Register failed:', error);
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    const added = inserted?.length ?? 0;
    const skipped = rows.length - added;
    const emailQueued = (inserted ?? []).filter((r) => r.email).length;

    // Optionally try to send right away (manual registration). If it fails,
    // the 10-minute worker keeps retrying, so nothing is lost.
    let send: { sent: number; failed: number; error?: string } | undefined;
    if (body?.sendNow && added > 0 && emailQueued > 0) {
      try {
        const r = await processQueue({
          onlyRegistrations: (inserted ?? []).filter((x) => x.email).map((x) => x.registration),
          limit: 20,
        });
        send = { sent: r.sent, failed: r.failed, error: r.errors[0] };
      } catch (e) {
        send = { sent: 0, failed: emailQueued, error: e instanceof Error ? e.message : 'Send failed' };
      }
    }

    return NextResponse.json({ success: true, added, skipped, invalid, emailQueued, send });
  } catch (error) {
    console.error('Register crashed:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Registration failed' },
      { status: 500 }
    );
  }
}
