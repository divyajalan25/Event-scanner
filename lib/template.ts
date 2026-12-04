import { getAdminClient } from './supabaseAdmin';
import { TICKET_HTML, DEFAULT_SUBJECT, DEFAULT_FROM_NAME } from './ticketTemplate';

export type EmailTemplate = {
  subject: string;
  fromName: string;
  html: string;
  isDefault: boolean;       // true = nothing saved yet, the built-in default is used
  updatedAt: string | null;
};

export const ALLOWED_PLACEHOLDERS = ['NAME', 'REG_NO', 'EMAIL', 'QR'];
const MAX_HTML_CHARS = 400_000;

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** Fills {{NAME}} etc. in the HTML. Values are HTML-escaped; {{QR}} becomes the inline image reference. */
export function renderHtml(html: string, vars: { NAME: string; REG_NO: string; EMAIL: string }) {
  return html
    .replace(/\{\{\s*QR\s*\}\}/g, 'cid:ticketqr')
    .replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => {
      const value = (vars as Record<string, string>)[key];
      return value === undefined ? '' : escapeHtml(value);
    });
}

/** Fills placeholders in the subject / sender name (plain text, no HTML escaping, one line). */
export function renderText(text: string, vars: { NAME: string; REG_NO: string; EMAIL: string }) {
  return text
    .replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => (vars as Record<string, string>)[key] ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim();
}

/** Returns an error message if the template is not acceptable, otherwise null. */
export function validateTemplate(input: { subject?: unknown; fromName?: unknown; html?: unknown }): string | null {
  const subject = typeof input.subject === 'string' ? input.subject.trim() : '';
  const fromName = typeof input.fromName === 'string' ? input.fromName.trim() : '';
  const html = typeof input.html === 'string' ? input.html : '';

  if (!subject) return 'Subject is required.';
  if (subject.length > 200) return 'Subject is too long (max 200 characters).';
  if (!fromName) return 'Sender name is required.';
  if (fromName.length > 80) return 'Sender name is too long (max 80 characters).';
  if (/[<>"]/.test(fromName)) return 'Sender name cannot contain < > or " characters.';
  if (!html.trim()) return 'The email HTML is empty.';
  if (html.length > MAX_HTML_CHARS) return 'The HTML file is too large (max about 400 KB).';

  const hasQr = /\{\{\s*QR\s*\}\}/.test(html) || html.includes('cid:ticketqr');
  if (!hasQr) {
    return 'The HTML must contain the QR image. Add  <img src="{{QR}}" width="220" alt="QR code">  where the QR should appear.';
  }

  const used = new Set<string>();
  for (const text of [html, subject, fromName]) {
    for (const m of text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)) used.add(m[1]);
  }
  const unknown = [...used].filter((k) => !ALLOWED_PLACEHOLDERS.includes(k));
  if (unknown.length > 0) {
    return `Unknown placeholder(s): ${unknown.map((k) => `{{${k}}}`).join(', ')}. Allowed: ${ALLOWED_PLACEHOLDERS.map((k) => `{{${k}}}`).join(', ')}.`;
  }

  return null;
}

export function defaultTemplate(): EmailTemplate {
  return {
    subject: DEFAULT_SUBJECT,
    fromName: DEFAULT_FROM_NAME,
    html: TICKET_HTML,
    isDefault: true,
    updatedAt: null,
  };
}

/**
 * Loads the saved template. If nothing was saved yet, returns the built-in default.
 * If the database cannot be read it THROWS on purpose: sending the wrong event's
 * email is worse than waiting for the next run.
 */
export async function loadTemplate(): Promise<EmailTemplate> {
  const { data, error } = await getAdminClient()
    .from('email_template')
    .select('subject, from_name, html, updated_at')
    .eq('id', 1)
    .maybeSingle();

  if (error) {
    throw new Error(`Cannot read email template (${error.message}). Run supabase/003_email_template.sql in the Supabase SQL Editor.`);
  }
  if (!data) return defaultTemplate();

  return {
    subject: data.subject,
    fromName: data.from_name,
    html: data.html,
    isDefault: false,
    updatedAt: data.updated_at,
  };
}
