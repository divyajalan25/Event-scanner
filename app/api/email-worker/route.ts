import { NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { createClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';
export const maxDuration = 300;

const MAX_EMAILS_PER_RUN = 100;
const CONCURRENCY = 5;
const MAX_CONSECUTIVE_FAILURES = 3;

function getAdminClient() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url || !serviceRoleKey) {
        throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
    }

    return createClient(url, serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
    });
}

function getBaseUrl() {
    if (process.env.NEXT_PUBLIC_SITE_URL) {
        return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '');
    }

    if (process.env.VERCEL_URL) {
        return `https://${process.env.VERCEL_URL}`;
    }

    throw new Error('Missing VERCEL_URL or NEXT_PUBLIC_SITE_URL');
}

function isAuthorized(request: Request) {
    const secret = process.env.CRON_SECRET;
    if (!secret) return false;

    return request.headers.get('authorization') === `Bearer ${secret}`;
}

export async function GET(request: Request) {
    if (!isAuthorized(request)) {
        return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const supabase = getAdminClient();
    const baseUrl = getBaseUrl();

    const { data: pending, error: fetchError } = await supabase
        .from('attendees')
        .select('registration, name, email, hash_string')
        .eq('email_sent', false)
        .not('email', 'is', null)
        .limit(MAX_EMAILS_PER_RUN);

    if (fetchError) {
        console.error('Email queue fetch failed:', fetchError);
        return NextResponse.json({ success: false, error: fetchError.message }, { status: 500 });
    }

    if (!pending || pending.length === 0) {
        return NextResponse.json({ success: true, message: 'No pending emails.', processed: 0, sent: 0, remaining: 0 });
    }

    let sent = 0;
    let failed = 0;
    let consecutiveFailures = 0;
    let stoppedBecauseOfFailures = false;

    for (let i = 0; i < pending.length; i += CONCURRENCY) {
        const batch = pending.slice(i, i + CONCURRENCY);

        const results = await Promise.all(
            batch.map(async (record) => {
                try {
                    const qrCodeDataUrl = await QRCode.toDataURL(record.hash_string);

                    const response = await fetch(`${baseUrl}/api/send-ticket`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'X-Email-Worker': '1',
                        },
                        body: JSON.stringify({
                            name: record.name,
                            email: record.email,
                            registrationNumber: record.registration,
                            qrCodeDataUrl,
                            accountIndex: 0,
                        }),
                        cache: 'no-store',
                    });

                    const result = await response.json().catch(() => ({}));

                    if (!response.ok || !result.success) {
                        throw new Error(result.error || `Email API returned ${response.status}`);
                    }

                    const emailTimestamp = new Date().toLocaleString('en-IN', {
                        timeZone: 'Asia/Kolkata',
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: true,
                    });

                    const { error: updateError } = await supabase
                        .from('attendees')
                        .update({ email_sent: true, email_timestamp: emailTimestamp })
                        .eq('registration', record.registration)
                        .eq('email_sent', false);

                    if (updateError) throw updateError;

                    return { success: true, registration: record.registration };
                } catch (error: any) {
                    return {
                        success: false,
                        registration: record.registration,
                        error: error?.message || 'Unknown email error',
                    };
                }
            })
        );

        for (const result of results) {
            if (result.success) {
                sent++;
                consecutiveFailures = 0;
            } else {
                failed++;
                consecutiveFailures++;
                console.error(`Email failed for ${result.registration}: ${result.error}`);
            }
        }

        // If the SMTP provider starts throttling, don't hammer it with the rest
        // of the queue. The next cron run will retry the remaining email_sent=false rows.
        if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
            stoppedBecauseOfFailures = true;
            break;
        }
    }

    const { count: remaining } = await supabase
        .from('attendees')
        .select('*', { count: 'exact', head: true })
        .eq('email_sent', false)
        .not('email', 'is', null);

    return NextResponse.json({
        success: true,
        processed: sent + failed,
        sent,
        failed,
        remaining: remaining ?? null,
        stoppedBecauseOfFailures,
        nextRetry: stoppedBecauseOfFailures ? 'next cron run' : 'next cron run if anything remains',
    });
}