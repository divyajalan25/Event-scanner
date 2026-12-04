import { NextResponse, after } from 'next/server';
import { checkAdmin, isCronRequest } from '../../../lib/auth';
import { processQueue } from '../../../lib/emailQueue';

export const runtime = 'nodejs';
export const maxDuration = 300;
export const dynamic = 'force-dynamic';

/**
 * GET  -> called by the scheduler (needs CRON_SECRET). It answers immediately
 *         ("started") and keeps sending emails in the background, so the
 *         scheduler's own timeout does not matter. Results go to the Vercel logs.
 * POST -> called by the admin page's "Send / Retry pending emails" button
 *         (needs a logged-in admin). Waits and returns the full result.
 *         Body: { "resetAttempts": true } is optional.
 *
 * Both respect the batch rule: at most EMAIL_BATCH_SIZE (default 100) emails
 * per SMTP account in any EMAIL_WINDOW_MINUTES (default 15) minutes.
 */
export async function GET(request: Request) {
  if (!isCronRequest(request)) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  // Answer the scheduler immediately and keep sending in the background
  // (a scheduler gives up waiting after ~30 seconds, sending takes longer).
  after(async () => {
    try {
      const result = await processQueue();
      console.log('Email worker finished:', JSON.stringify(result));
    } catch (error) {
      console.error('Email worker crashed:', error);
    }
  });

  return NextResponse.json({ success: true, started: true }, { status: 202 });
}

export async function POST(request: Request) {
  const auth = await checkAdmin(request);
  if (!auth.ok) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => ({}));

  try {
    const result = await processQueue({ resetAttempts: Boolean(body?.resetAttempts) });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Email worker failed';
    console.error('Email worker crashed:', error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
