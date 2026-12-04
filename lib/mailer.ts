import nodemailer, { Transporter } from 'nodemailer';
import QRCode from 'qrcode';
import { EmailTemplate, renderHtml, renderText } from './template';

type SmtpAccount = { user: string; pass: string };

function getAccounts(): SmtpAccount[] {
  return [
    { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    { user: process.env.SMTP_USER_2, pass: process.env.SMTP_PASS_2 },
  ].filter((a): a is SmtpAccount => Boolean(a.user && a.pass));
}

export function smtpAccountCount() {
  return getAccounts().length;
}

const transporters = new Map<string, Transporter>();

function getTransporter(account: SmtpAccount): Transporter {
  const existing = transporters.get(account.user);
  if (existing) return existing;

  const port = Number(process.env.SMTP_PORT) || 587;
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: account.user, pass: account.pass },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });
  transporters.set(account.user, transporter);
  return transporter;
}

export type TicketInput = {
  name: string;
  email: string;
  registration: string;
  hashString: string;
  template: EmailTemplate;
  /** Which SMTP account to try first (0 = SMTP_USER, 1 = SMTP_USER_2). */
  preferredAccount?: number;
};

/**
 * Sends one ticket email and returns the index of the mailbox that sent it.
 * Tries the preferred SMTP account first and, if it fails, falls back to the
 * other configured account(s). Throws if all fail.
 */
export async function sendTicketEmail(input: TicketInput): Promise<number> {
  const accounts = getAccounts();
  if (!process.env.SMTP_HOST) throw new Error('SMTP_HOST is not configured');
  if (accounts.length === 0) throw new Error('No SMTP account configured (SMTP_USER / SMTP_PASS)');

  const qrBuffer = await QRCode.toBuffer(input.hashString, { width: 440, margin: 1 });

  const vars = { NAME: input.name, REG_NO: input.registration, EMAIL: input.email };
  const html = renderHtml(input.template.html, vars);
  const subject = renderText(input.template.subject, vars);
  const fromName = renderText(input.template.fromName, vars).replace(/"/g, '');

  const first = Math.min(Math.max(0, input.preferredAccount ?? 0), accounts.length - 1);
  const order = [first, ...accounts.map((_, i) => i).filter((i) => i !== first)];

  let lastError: unknown = null;

  for (const index of order) {
    const account = accounts[index];
    try {
      await getTransporter(account).sendMail({
        from: `"${fromName}" <${account.user}>`,
        to: input.email,
        subject,
        html,
        attachments: [
          {
            filename: 'ticket-qr.png',
            content: qrBuffer,
            contentType: 'image/png',
            cid: 'ticketqr',
          },
        ],
      });
      return index; // which mailbox actually sent it (0 = SMTP_USER, 1 = SMTP_USER_2)
    } catch (err) {
      lastError = err;
      console.error(`SMTP account #${index} failed for ${input.registration}:`, err);
    }
  }

  throw lastError instanceof Error ? lastError : new Error('All SMTP accounts failed');
}
