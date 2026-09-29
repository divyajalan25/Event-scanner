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
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY'
    );
  }

  return createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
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

  if (!secret) {
    return false;
  }

  return request.headers.get('authorization') === `Bearer ${secret}`;
}

export async function GET(request: Request) {
  // Protect the worker endpoint.
  if (!isAuthorized(request)) {
    return NextResponse.json(
      {
        success: false,
        error: 'Unauthorized',
      },
      {
        status: 401,
      }
    );
  }

  try {
    const supabase = getAdminClient();
    const baseUrl = getBaseUrl();

    // Get pending emails.
    const { data: pending, error: fetchError } = await supabase
      .from('attendees')
      .select('registration, name, email, hash_string')
      .eq('email_sent', false)
      .not('email', 'is', null)
      .limit(MAX_EMAILS_PER_RUN);

    if (fetchError) {
      console.error('Email queue fetch failed:', fetchError);

      return NextResponse.json(
        {
          success: false,
          error: fetchError.message,
        },
        {
          status: 500,
        }
      );
    }

    // Nothing to send.
    if (!pending || pending.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'No pending emails.',
        processed: 0,
        sent: 0,
        failed: 0,
        remaining: 0,
      });
    }

    let sent = 0;
    let failed = 0;
    let consecutiveFailures = 0;
    let stoppedBecauseOfFailures = false;

    // Process emails in controlled batches.
    for (let i = 0; i < pending.length; i += CONCURRENCY) {
      const batch = pending.slice(i, i + CONCURRENCY);

      const results = await Promise.all(
        batch.map(async (record) => {
          try {
            // Generate QR code.
            const qrCodeDataUrl = await QRCode.toDataURL(record.hash_string);

            // Send through the existing single-email API.
            const response = await fetch(
              `${baseUrl}/api/send-ticket`,
              {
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
              }
            );

            const result = await response.json().catch(() => ({}));

            if (!response.ok || !result.success) {
              const errorMessage =
                typeof result.error === 'string'
                  ? result.error
                  : result.error
                    ? JSON.stringify(result.error)
                    : `Email API returned ${response.status}`;

              throw new Error(errorMessage);
            }

            // Use the same timestamp format as the admin page.
            const emailTimestamp = new Date().toLocaleString('en-IN', {
              timeZone: 'Asia/Kolkata',
              day: 'numeric',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
              hour12: true,
            });

            // Mark the email as sent.
            const { error: updateError } = await supabase
              .from('attendees')
              .update({
                email_sent: true,
                email_timestamp: emailTimestamp,
              })
              .eq('registration', record.registration)
              .eq('email_sent', false);

            if (updateError) {
              throw updateError;
            }

            return {
              success: true,
              registration: record.registration,
            };
          } catch (error: any) {
            const errorMessage =
              error instanceof Error
                ? error.message
                : typeof error === 'string'
                  ? error
                  : JSON.stringify(error);

            console.error(
              `Email failed for ${record.registration}:`,
              error
            );

            return {
              success: false,
              registration: record.registration,
              error: errorMessage || 'Unknown email error',
            };
          }
        })
      );

      // Count results.
      for (const result of results) {
        if (result.success) {
          sent++;
          consecutiveFailures = 0;
        } else {
          failed++;
          consecutiveFailures++;

          console.error(
            `Email failed for ${result.registration}: ${result.error}`
          );
        }
      }

      // Stop if SMTP appears to be failing repeatedly.
      if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
        stoppedBecauseOfFailures = true;
        break;
      }
    }

    // Count what is still waiting in the queue.
    const { count: remaining, error: countError } = await supabase
      .from('attendees')
      .select('*', {
        count: 'exact',
        head: true,
      })
      .eq('email_sent', false)
      .not('email', 'is', null);

    if (countError) {
      console.error('Failed to count remaining emails:', countError);
    }

    return NextResponse.json({
      success: true,
      processed: sent + failed,
      sent,
      failed,
      remaining: remaining ?? null,
      stoppedBecauseOfFailures,
      nextRetry: stoppedBecauseOfFailures
        ? 'next cron run'
        : 'next cron run if anything remains',
    });
  } catch (error: any) {
    const errorMessage =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
          ? error
          : JSON.stringify(error);

    console.error('Email worker crashed:', error);

    return NextResponse.json(
      {
        success: false,
        error: errorMessage || 'Email worker failed',
      },
      {
        status: 500,
      }
    );
  }
}
