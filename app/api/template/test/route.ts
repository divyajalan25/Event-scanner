import { NextResponse } from 'next/server';
import { checkAdmin } from '../../../../lib/auth';
import { sendTicketEmail } from '../../../../lib/mailer';
import { loadTemplate, validateTemplate } from '../../../../lib/template';

export const runtime = 'nodejs';
export const maxDuration = 60;

/**
 * Admin only. Sends ONE sample email so you can check the design before the real send.
 * Body: { email, subject?, fromName?, html? }  - if html is given, that (unsaved) design is tested.
 */
export async function POST(request: Request) {
  const auth = await checkAdmin(request);
  if (!auth.ok) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });

  try {
    const body = await request.json().catch(() => ({}));
    const email = String(body?.email ?? '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ success: false, error: 'Enter a valid email address for the test.' }, { status: 400 });
    }

    let template = await loadTemplate();
    if (typeof body?.html === 'string' && body.html.trim()) {
      const problem = validateTemplate(body);
      if (problem) return NextResponse.json({ success: false, error: problem }, { status: 400 });
      template = { ...template, subject: String(body.subject).trim(), fromName: String(body.fromName).trim(), html: String(body.html) };
    }

    await sendTicketEmail({
      name: 'Test Student',
      email,
      registration: 'TEST0001',
      hashString: 'TEST-PASS-NOT-A-REAL-TICKET',
      template,
      preferredAccount: 0,
    });

    return NextResponse.json({ success: true });
  } catch (e) {
    return NextResponse.json({ success: false, error: e instanceof Error ? e.message : 'Test email failed' }, { status: 500 });
  }
}
