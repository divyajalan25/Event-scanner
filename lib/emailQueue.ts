import { getAdminClient } from './supabaseAdmin';
import { sendTicketEmail, smtpAccountCount } from './mailer';
import { loadTemplate } from './template';

// ─── Tunables (can be overridden with environment variables) ────────────────
const BATCH_SIZE = Number(process.env.EMAIL_BATCH_SIZE) || 100;         // emails PER MAILBOX per batch...
const WINDOW_MINUTES = Number(process.env.EMAIL_WINDOW_MINUTES) || 10;  // ...then a break of this many minutes
const DAILY_LIMIT_PER_ACCOUNT = Number(process.env.SMTP_DAILY_LIMIT) || 1600; // safety cap per mailbox per 24h
const SEND_DELAY_MS =
  process.env.EMAIL_DELAY_MS !== undefined ? Number(process.env.EMAIL_DELAY_MS) : 2000; // pause between emails
const MAX_ATTEMPTS = 20;             // give up on one email after this many failed tries
const RETRY_AFTER_MINUTES = 8;       // a failed/stuck email waits this long before the next try
const MAX_CONSECUTIVE_FAILURES = 6;  // SMTP is probably down: stop and let the next run retry
const DEFAULT_MAX_RUN_MS = 240_000;  // stay safely under the 300s function limit
const MAX_WAIT_MINUTES = 30;         // never tell the caller to wait longer than this before checking again

export type QueueResult = {
  sent: number;
  failed: number;
  processed: number;
  windowFull: boolean;               // the batch of 100 is used up; a break is running
  dailyFull: boolean;                // every mailbox reached its daily limit
  nextBatchInMinutes: number | null; // when sending may continue (set when windowFull or dailyFull)
  usage: number[];                   // emails sent in the last 24h per mailbox [mailbox 1, mailbox 2, ...]
  batchUsage: number[];              // emails sent in the current batch window per mailbox
  dailyLimit: number;
  remaining: number | null;          // unsent emails still waiting (including ones that gave up)
  gaveUp: number | null;             // emails that reached MAX_ATTEMPTS
  noEmail: number | null;            // attendees with an empty email column (cannot be mailed)
  stopped: string | null;            // why the run stopped early, if it did
  errors: string[];                  // first few error messages, handy for debugging
};

type Claimed = {
  registration: string;
  name: string;
  email: string;
  hash_string: string;
  email_attempts: number;
};

function readableIst(date: Date) {
  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function errMsg(e: unknown) {
  if (e instanceof Error) return e.message;
  if (typeof e === 'string') return e;
  try {
    return JSON.stringify(e);
  } catch {
    return 'Unknown error';
  }
}

/**
 * Sends pending ticket emails.
 *  - Rows are "claimed" in the database first, so two runs never send the same email.
 *  - Sends one email every SEND_DELAY_MS, one mailbox at a time (never in parallel):
 *    BATCH_SIZE from mailbox 1, then BATCH_SIZE from mailbox 2, then a WINDOW_MINUTES break.
 *  - Each mailbox also stops at DAILY_LIMIT_PER_ACCOUNT per 24h (safety cap).
 *  - A failed email is retried after RETRY_AFTER_MINUTES, up to MAX_ATTEMPTS times.
 *  - onlyRegistrations: send only these rows (used right after manual registration).
 *  - resetAttempts: give failed emails a fresh start (admin "Start" button).
 */
export async function processQueue(options: {
  limit?: number;
  onlyRegistrations?: string[];
  resetAttempts?: boolean;
  maxRunMs?: number;
} = {}): Promise<QueueResult> {
  const supabase = getAdminClient();
  const startedAt = Date.now();
  const requestedLimit = options.limit ?? Number.MAX_SAFE_INTEGER;
  const maxRunMs = options.maxRunMs ?? DEFAULT_MAX_RUN_MS;

  if (options.resetAttempts) {
    const { error } = await supabase
      .from('attendees')
      .update({ email_attempts: 0, email_claimed_at: null })
      .eq('email_sent', false)
      .not('email', 'is', null);
    if (error) throw new Error(`Could not reset attempts: ${error.message}`);
  }

  // The active email design (loaded once per run; throws if it cannot be read)
  const template = await loadTemplate();

  const accounts = Math.max(1, smtpAccountCount());
  const windowStart = new Date(Date.now() - WINDOW_MINUTES * 60_000).toISOString();
  const dayStart = new Date(Date.now() - 24 * 3600_000).toISOString();

  // How many did each mailbox send in the last 24 hours and in the current batch window?
  // (older rows without a mailbox number count as mailbox 1)
  const countSent = async (mailbox: number, since: string) => {
    const base = supabase
      .from('attendees')
      .select('*', { count: 'exact', head: true })
      .eq('email_sent', true)
      .gte('email_sent_at', since);
    const { count, error } = await (mailbox === 0
      ? base.or('email_sent_via.eq.0,email_sent_via.is.null')
      : base.eq('email_sent_via', mailbox));
    if (error) {
      throw new Error(
        `Cannot count mailbox usage (${error.message}). Run supabase/002_account_tracking.sql in the Supabase SQL Editor first.`
      );
    }
    return count ?? 0;
  };

  const sentToday: number[] = [];
  const sentInBatch: number[] = [];
  for (let i = 0; i < accounts; i++) {
    sentToday.push(await countSent(i, dayStart));
    sentInBatch.push(await countSent(i, windowStart));
  }

  // First mailbox that still has room in this batch AND today. -1 = none.
  const pickAccount = () =>
    sentToday.findIndex((today, i) => today < DAILY_LIMIT_PER_ACCOUNT && sentInBatch[i] < BATCH_SIZE);

  const allowedNow = sentToday.reduce(
    (sum, today, i) =>
      sum + Math.max(0, Math.min(DAILY_LIMIT_PER_ACCOUNT - today, BATCH_SIZE - sentInBatch[i])),
    0
  );
  const limit = Math.min(requestedLimit, allowedNow);

  const result: QueueResult = {
    sent: 0, failed: 0, processed: 0,
    windowFull: false, dailyFull: false, nextBatchInMinutes: null,
    usage: sentToday, batchUsage: sentInBatch, dailyLimit: DAILY_LIMIT_PER_ACCOUNT,
    remaining: null, gaveUp: null, noEmail: null, stopped: null, errors: [],
  };
  let consecutiveFailures = 0;

  while (result.processed < limit) {
    if (Date.now() - startedAt > maxRunMs) {
      result.stopped = 'time limit reached; next run continues';
      break;
    }

    const accountIndex = pickAccount();
    if (accountIndex === -1) break; // every mailbox is at its daily limit

    const { data, error } = await supabase.rpc('claim_pending_emails', {
      batch_size: 1,
      stale_minutes: RETRY_AFTER_MINUTES,
      max_attempts: MAX_ATTEMPTS,
      only_regs: options.onlyRegistrations?.length ? options.onlyRegistrations : null,
    });
    if (error) throw new Error(`claim_pending_emails failed: ${error.message}. Did you run the SQL file?`);

    const row = ((data ?? []) as Claimed[])[0];
    if (!row) break; // nothing (more) to send

    result.processed++;

    let usedAccount: number;
    try {
      usedAccount = await sendTicketEmail({
        name: row.name || 'Attendee',
        email: row.email,
        registration: row.registration,
        hashString: row.hash_string,
        template,
        preferredAccount: accountIndex,
      });
    } catch (e) {
      const message = errMsg(e);
      await supabase
        .from('attendees')
        .update({ email_last_error: message.slice(0, 500) })
        .eq('registration', row.registration);
      result.failed++;
      consecutiveFailures++;
      if (result.errors.length < 5) result.errors.push(`${row.registration}: ${message}`);

      if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
        result.stopped = 'too many failures in a row (SMTP problem?); it will retry later';
        break;
      }
      if (SEND_DELAY_MS > 0) await new Promise((r) => setTimeout(r, SEND_DELAY_MS));
      continue;
    }

    // The email is out. Record it (retry the DB write once, because a missing
    // "sent" flag would cause a duplicate email later).
    const now = new Date();
    const update = {
      email_sent: true,
      email_sent_at: now.toISOString(),
      email_timestamp: readableIst(now),
      email_sent_via: usedAccount,
      email_last_error: null,
    };
    let { error: updateError } = await supabase
      .from('attendees').update(update).eq('registration', row.registration);
    if (updateError) {
      ({ error: updateError } = await supabase
        .from('attendees').update(update).eq('registration', row.registration));
    }
    if (updateError) console.error(`Sent but could not mark ${row.registration}:`, updateError);

    result.sent++;
    consecutiveFailures = 0;
    sentToday[usedAccount] = (sentToday[usedAccount] ?? 0) + 1;
    sentInBatch[usedAccount] = (sentInBatch[usedAccount] ?? 0) + 1;

    // Small pause before the next email
    if (result.processed < limit && SEND_DELAY_MS > 0) {
      await new Promise((r) => setTimeout(r, SEND_DELAY_MS));
    }
  }

  // ── Work out whether a break is running and for how long ──
  const noRoom = pickAccount() === -1;
  result.dailyFull = noRoom && sentToday.every((n) => n >= DAILY_LIMIT_PER_ACCOUNT);
  result.windowFull = noRoom && !result.dailyFull;

  if (result.windowFull || result.dailyFull) {
    let waitMinutes = 1;

    if (result.windowFull) {
      // The break starts after the LAST email of the batch.
      const { data: newest } = await supabase
        .from('attendees')
        .select('email_sent_at')
        .eq('email_sent', true)
        .gte('email_sent_at', windowStart)
        .order('email_sent_at', { ascending: false })
        .limit(1);
      const last = newest?.[0]?.email_sent_at ? new Date(newest[0].email_sent_at).getTime() : Date.now();
      waitMinutes = Math.max(waitMinutes, Math.ceil((last + WINDOW_MINUTES * 60_000 - Date.now()) / 60_000));
    }

    if (result.dailyFull) {
      // A mailbox frees up when its oldest email in the last 24h becomes 24h old.
      const { data: oldest } = await supabase
        .from('attendees')
        .select('email_sent_at')
        .eq('email_sent', true)
        .gte('email_sent_at', dayStart)
        .order('email_sent_at', { ascending: true })
        .limit(1);
      const first = oldest?.[0]?.email_sent_at ? new Date(oldest[0].email_sent_at).getTime() : Date.now();
      waitMinutes = Math.max(waitMinutes, Math.ceil((first + 24 * 3600_000 - Date.now()) / 60_000));
    }

    result.nextBatchInMinutes = Math.min(waitMinutes, MAX_WAIT_MINUTES);
  }

  // ── Final counts ──
  const { count: remaining } = await supabase
    .from('attendees')
    .select('*', { count: 'exact', head: true })
    .eq('email_sent', false)
    .not('email', 'is', null);

  const { count: gaveUp } = await supabase
    .from('attendees')
    .select('*', { count: 'exact', head: true })
    .eq('email_sent', false)
    .not('email', 'is', null)
    .gte('email_attempts', MAX_ATTEMPTS);

  const { count: noEmail } = await supabase
    .from('attendees')
    .select('*', { count: 'exact', head: true })
    .is('email', null);

  result.remaining = remaining ?? null;
  result.gaveUp = gaveUp ?? null;
  result.noEmail = noEmail ?? null;
  return result;
}
