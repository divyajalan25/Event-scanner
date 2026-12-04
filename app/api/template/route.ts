import { NextResponse } from 'next/server';
import { checkAdmin } from '../../../lib/auth';
import { getAdminClient } from '../../../lib/supabaseAdmin';
import { loadTemplate, validateTemplate } from '../../../lib/template';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET: the active template (saved one, or the built-in default). Admin only. */
export async function GET(request: Request) {
  const auth = await checkAdmin(request);
  if (!auth.ok) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });

  try {
    const template = await loadTemplate();
    return NextResponse.json({ success: true, template });
  } catch (e) {
    return NextResponse.json({ success: false, error: e instanceof Error ? e.message : 'Failed to load' }, { status: 500 });
  }
}

/** POST { subject, fromName, html }  -> save.   POST { reset: true } -> back to the built-in default. */
export async function POST(request: Request) {
  const auth = await checkAdmin(request);
  if (!auth.ok) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });

  try {
    const body = await request.json().catch(() => ({}));
    const supabase = getAdminClient();

    if (body?.reset) {
      const { error } = await supabase.from('email_template').delete().eq('id', 1);
      if (error) throw new Error(error.message);
      return NextResponse.json({ success: true, template: await loadTemplate() });
    }

    const problem = validateTemplate(body);
    if (problem) return NextResponse.json({ success: false, error: problem }, { status: 400 });

    const { error } = await supabase.from('email_template').upsert({
      id: 1,
      subject: String(body.subject).trim(),
      from_name: String(body.fromName).trim(),
      html: String(body.html),
      updated_at: new Date().toISOString(),
      updated_by: auth.who,
    });
    if (error) throw new Error(error.message);

    return NextResponse.json({ success: true, template: await loadTemplate() });
  } catch (e) {
    return NextResponse.json({ success: false, error: e instanceof Error ? e.message : 'Failed to save' }, { status: 500 });
  }
}
