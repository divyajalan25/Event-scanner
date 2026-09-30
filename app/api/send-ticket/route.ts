import { NextResponse } from 'next/server';
import nodemailer from 'nodemailer';

// ─── SMTP ACCOUNT POOL CONFIGURATION ─────────────────────────────────────────
const SMTP_ACCOUNTS = [
  { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  { user: process.env.SMTP_USER_2, pass: process.env.SMTP_PASS_2 },
].filter((account): account is { user: string; pass: string } =>
  Boolean(account.user && account.pass)
);

const PORT = Number(process.env.SMTP_PORT) || 587;

// ─── HELPERS ─────────────────────────────────────────────────────────────────
const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const renderTemplate = (template: string, vars: Record<string, string>) =>
  template.replace(/\{\{(\w+)\}\}/g, (_, key) => escapeHtml(vars[key] ?? ''));

// Converts "data:image/png;base64,...." into a Buffer for an inline (CID) attachment.
// Gmail and most clients block data: URLs inside <img>, so the QR is attached instead.
function dataUrlToBuffer(dataUrl: string) {
  const match = /^data:(image\/(?:png|jpeg|jpg|gif));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return null;
  return { contentType: match[1], buffer: Buffer.from(match[2], 'base64') };
}

// ─── HTML TICKET TEMPLATE ────────────────────────────────────────────────────
// Placeholders: {{NAME}}, {{REG_NO}}. QR is attached inline (cid:ticketqr).
const TICKET_HTML = `<!DOCTYPE html>
<html lang="en" dir="ltr" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="dark only">
<meta name="supported-color-schemes" content="dark">
<title>Your Ticket — ODI Screening</title>
<style type="text/css">
  html,body{margin:0!important;padding:0!important;width:100%!important;background:#0a0a0a!important}
  table{border-collapse:collapse!important;border-spacing:0!important;mso-table-lspace:0pt;mso-table-rspace:0pt}
  img{border:0;outline:none;text-decoration:none;display:block;-ms-interpolation-mode:bicubic}
  a{text-decoration:none}
  a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
  @media only screen and (max-width:620px){
    .outer{padding:0!important}
    .card{border-left:0!important;border-right:0!important}
    .pad{padding-left:18px!important;padding-right:18px!important}
    .title{font-size:30px!important;line-height:34px!important}
    .stack{display:block!important;width:100%!important;box-sizing:border-box!important}
    .cell-border{border-left:0!important;border-top:1px solid #2a2a2a!important}
    .btn{display:block!important;width:100%!important;box-sizing:border-box!important}
    .qr{width:200px!important;height:200px!important}
  }
</style>
</head>
<body style="margin:0;padding:0;background:#0a0a0a;font-family:Arial,Helvetica,sans-serif;">

<!-- Preheader -->
<div style="display:none!important;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">
  Your entry ticket for the ODI Screening — India vs West Indies, 30 September 2026, 8:00 PM · AB-02. Show the QR code at the entrance.
</div>

<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="background:#0a0a0a;">
<tr>
<td align="center" class="outer" style="padding:24px 10px;">

  <table role="presentation" class="card" width="640" border="0" cellpadding="0" cellspacing="0" style="width:100%;max-width:640px;background:#121212;border:1px solid #262626;">

    <!-- Accent bar -->
    <tr><td style="height:4px;line-height:4px;font-size:0;background:#9f1d25;">&nbsp;</td></tr>

    <!-- Heading -->
    <tr>
      <td align="center" class="pad" style="padding:34px 32px 8px;background:#121212;">
        <div style="font-size:11px;line-height:16px;font-weight:700;letter-spacing:3px;color:#c43a44;text-transform:uppercase;">Hostel ODI Screening</div>
        <div class="title" style="font-size:36px;line-height:40px;font-weight:800;color:#f5f2ef;margin-top:10px;">Your Ticket</div>
        <div style="font-size:15px;line-height:22px;color:#a9a29d;margin-top:8px;">Registration confirmed. See you at the screening.</div>
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" align="center" style="margin-top:18px;">
          <tr><td style="width:48px;height:2px;line-height:2px;font-size:0;background:#9f1d25;">&nbsp;</td></tr>
        </table>
      </td>
    </tr>

    <!-- Greeting -->
    <tr>
      <td class="pad" style="padding:18px 32px 0;background:#121212;">
        <div style="font-size:14px;line-height:22px;color:#b9b2ad;text-align:center;">
          Hi <strong style="color:#f5f2ef;">{{NAME}}</strong>, your seat is reserved. Please show the QR code below at the entrance.
        </div>
      </td>
    </tr>

    <!-- Ticket -->
    <tr>
      <td class="pad" style="padding:24px 32px 0;background:#121212;">
        <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="background:#181818;border:1px solid #2a2a2a;border-radius:10px;">

          <!-- Ticket header -->
          <tr>
            <td align="center" style="padding:18px 20px 14px;">
              <div style="font-size:10px;line-height:14px;font-weight:700;letter-spacing:2px;color:#8f8882;text-transform:uppercase;">Admit One</div>
              <div style="font-size:20px;line-height:26px;font-weight:800;color:#f5f2ef;margin-top:4px;">ODI Screening</div>
              <div style="font-size:13px;line-height:19px;color:#a9a29d;margin-top:2px;">India vs West Indies</div>
            </td>
          </tr>

          <!-- Perforation -->
          <tr>
            <td style="padding:0 16px;">
              <div style="border-top:2px dashed #2f2f2f;height:0;line-height:0;font-size:0;">&nbsp;</div>
            </td>
          </tr>

          <!-- QR -->
          <tr>
            <td align="center" style="padding:22px 20px 8px;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" align="center">
                <tr>
                  <td style="background:#ffffff;padding:12px;border-radius:8px;">
                    <img class="qr" src="cid:ticketqr"
                         alt="Entry QR code" width="220" height="220" style="display:block;width:220px;height:220px;border:0;">
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Perforation -->
          <tr>
            <td style="padding:14px 16px 0;">
              <div style="border-top:2px dashed #2f2f2f;height:0;line-height:0;font-size:0;">&nbsp;</div>
            </td>
          </tr>

          <!-- Attendee -->
          <tr>
            <td style="padding:0;">
              <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0">
                <tr>
                  <td class="stack" width="50%" valign="top" style="padding:16px 20px;">
                    <div style="font-size:10px;line-height:14px;font-weight:700;letter-spacing:1.5px;color:#8f8882;text-transform:uppercase;">Name</div>
                    <div style="font-size:15px;line-height:21px;font-weight:700;color:#f5f2ef;margin-top:3px;">{{NAME}}</div>
                  </td>
                  <td class="stack cell-border" width="50%" valign="top" style="padding:16px 20px;border-left:1px solid #2a2a2a;">
                    <div style="font-size:10px;line-height:14px;font-weight:700;letter-spacing:1.5px;color:#8f8882;text-transform:uppercase;">Registration No.</div>
                    <div style="font-size:15px;line-height:21px;font-weight:700;color:#f5f2ef;margin-top:3px;">{{REG_NO}}</div>
                  </td>
                </tr>
                <tr>
                  <td class="stack" width="50%" valign="top" style="padding:16px 20px;border-top:1px solid #2a2a2a;">
                    <div style="font-size:10px;line-height:14px;font-weight:700;letter-spacing:1.5px;color:#8f8882;text-transform:uppercase;">Date</div>
                    <div style="font-size:15px;line-height:21px;font-weight:700;color:#f5f2ef;margin-top:3px;">30 September 2026</div>
                    <div style="font-size:13px;line-height:19px;color:#a9a29d;">Wednesday</div>
                  </td>
                  <td class="stack cell-border" width="50%" valign="top" style="padding:16px 20px;border-top:1px solid #2a2a2a;border-left:1px solid #2a2a2a;">
                    <div style="font-size:10px;line-height:14px;font-weight:700;letter-spacing:1.5px;color:#8f8882;text-transform:uppercase;">Time</div>
                    <div style="font-size:15px;line-height:21px;font-weight:700;color:#f5f2ef;margin-top:3px;">8:00 PM</div>
                  </td>
                </tr>
                <tr>
                  <td class="stack" width="50%" valign="top" style="padding:16px 20px;border-top:1px solid #2a2a2a;">
                    <div style="font-size:10px;line-height:14px;font-weight:700;letter-spacing:1.5px;color:#8f8882;text-transform:uppercase;">Venue</div>
                    <div style="font-size:15px;line-height:21px;font-weight:700;color:#f5f2ef;margin-top:3px;">AB-02</div>
                  </td>
                  <td class="stack cell-border" width="50%" valign="top" style="padding:16px 20px;border-top:1px solid #2a2a2a;border-left:1px solid #2a2a2a;">
                    <div style="font-size:10px;line-height:14px;font-weight:700;letter-spacing:1.5px;color:#8f8882;text-transform:uppercase;">Match</div>
                    <div style="font-size:15px;line-height:21px;font-weight:700;color:#f5f2ef;margin-top:3px;">India vs West Indies</div>
                    <div style="font-size:13px;line-height:19px;color:#a9a29d;">ODI · Guwahati</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Note -->
    <tr>
      <td class="pad" style="padding:24px 32px 0;background:#121212;">
        <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0">
          <tr>
            <td style="padding:16px 18px;background:#181818;border-left:3px solid #9f1d25;">
              <div style="font-size:16px;line-height:22px;font-weight:700;color:#f5f2ef;">Before you arrive</div>
              <div style="font-size:14px;line-height:21px;color:#b9b2ad;margin-top:5px;">Keep this email handy and have the QR code ready on your phone for a quick check-in.</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Organizer -->
    <tr>
      <td align="center" class="pad" style="padding:24px 32px 0;background:#121212;">
        <div style="font-size:10px;line-height:15px;letter-spacing:1.5px;color:#8f8882;text-transform:uppercase;">Organized by</div>
        <div style="font-size:14px;line-height:20px;font-weight:700;color:#d8d1cc;margin-top:3px;">Hostel Events Committee</div>
      </td>
    </tr>

    <!-- Follow -->
    <tr>
      <td class="pad" style="padding:28px 32px 32px;background:#121212;">
        <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="background:#181818;border:1px solid #2a2a2a;border-radius:8px;">
          <tr>
            <td align="center" style="padding:22px 20px;">
              <div style="font-size:16px;line-height:22px;font-weight:700;color:#f5f2ef;">Stay Updated</div>
              <div style="font-size:13px;line-height:20px;color:#a9a29d;margin-top:5px;">Hostel announcements, events and notices — all on our official Instagram page.</div>
              <div style="margin-top:16px;">
                <a href="https://www.instagram.com/hostel.vitb/" target="_blank" class="btn"
                   style="display:inline-block;background:#9f1d25;color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:18px;font-weight:700;letter-spacing:.5px;text-align:center;padding:12px 26px;border-radius:6px;">Follow @hostel.vitb</a>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Footer -->
    <tr>
      <td class="pad" style="padding:26px 32px 24px;background:#0d0d0d;border-top:1px solid #262626;text-align:left;">
        <div style="font-size:14px;line-height:20px;color:#a9a29d;">Regards,</div>
        <div style="font-size:15px;line-height:21px;font-weight:700;color:#c43a44;margin-top:2px;">Member Secretary</div>
        <div style="font-size:14px;line-height:21px;color:#a9a29d;">Hostel Administrative Council</div>
        <div style="font-size:14px;line-height:21px;color:#a9a29d;">VIT Bhopal University</div>

        <div style="height:1px;line-height:1px;font-size:0;background:#262626;margin:20px 0;">&nbsp;</div>

        <div style="font-size:13px;line-height:20px;color:#7d7671;">Kothri Kalan, Bhopal-Indore Highway,<br>Dist. Sehore, Madhya Pradesh – 466114</div>

        <div style="font-size:13px;line-height:20px;margin-top:14px;">
          <a href="tel:7869315910" style="color:#d04a54;text-decoration:none;">7869315910</a><span style="color:#5a534f;padding:0 6px;">|</span><a href="tel:7024240871" style="color:#d04a54;text-decoration:none;">7024240871</a><span style="color:#5a534f;padding:0 6px;">|</span><a href="tel:7024240862" style="color:#d04a54;text-decoration:none;">7024240862</a>
        </div>

        <div style="font-size:13px;line-height:20px;margin-top:14px;color:#5a534f;">
          <a href="https://www.facebook.com/VITUnivBhopal" target="_blank" style="color:#a9a29d;text-decoration:none;">Facebook</a>&nbsp;&nbsp;•&nbsp;&nbsp;<a href="https://www.instagram.com/vit.bhopal" target="_blank" style="color:#a9a29d;text-decoration:none;">Instagram</a>&nbsp;&nbsp;•&nbsp;&nbsp;<a href="https://www.linkedin.com/company/vit-bhopal-university" target="_blank" style="color:#a9a29d;text-decoration:none;">LinkedIn</a>&nbsp;&nbsp;•&nbsp;&nbsp;<a href="https://www.youtube.com/c/VITBHOPALOfficial" target="_blank" style="color:#a9a29d;text-decoration:none;">YouTube</a>
        </div>

        <div style="font-size:14px;line-height:20px;font-weight:700;margin-top:16px;">
          <a href="https://vitbhopal.ac.in/" target="_blank" style="color:#c43a44;text-decoration:none;">www.vitbhopal.ac.in</a>
        </div>
      </td>
    </tr>

  </table>

</td>
</tr>
</table>
</body>
</html>

`;

export async function POST(request: Request) {
  try {
    const { name, email, registrationNumber, qrCodeDataUrl, accountIndex: rawAccountIndex } =
      await request.json();

    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      return NextResponse.json({ success: false, error: 'Missing or invalid recipient email' }, { status: 400 });
    }
    if (!name || !registrationNumber) {
      return NextResponse.json({ success: false, error: 'Missing name or registrationNumber' }, { status: 400 });
    }
    const qr = typeof qrCodeDataUrl === 'string' ? dataUrlToBuffer(qrCodeDataUrl) : null;
    if (!qr) {
      return NextResponse.json({ success: false, error: 'Missing or invalid qrCodeDataUrl' }, { status: 400 });
    }

    if (SMTP_ACCOUNTS.length === 0) {
      return NextResponse.json({ success: false, error: 'No SMTP accounts configured.' }, { status: 500 });
    }

    const accountIndex = Math.min(
      Math.max(0, Number.isInteger(rawAccountIndex) ? rawAccountIndex : 0),
      SMTP_ACCOUNTS.length - 1
    );
    const activeAccount = SMTP_ACCOUNTS[accountIndex];

    const html = renderTemplate(TICKET_HTML, {
      NAME: String(name),
      REG_NO: String(registrationNumber),
    });

    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: PORT,
      secure: PORT === 465,
      auth: { user: activeAccount.user, pass: activeAccount.pass },
    });

    await transporter.sendMail({
      from: '"Hostel Events Committee" <' + activeAccount.user + '>',
      to: email,
      subject: 'Your ODI Screening Ticket',
      html,
      attachments: [
        {
          filename: 'ticket-qr.png',
          content: qr.buffer,
          contentType: qr.contentType,
          cid: 'ticketqr',
        },
      ],
    });

    return NextResponse.json({ success: true, message: 'Ticket sent successfully!' });
  } catch (error: any) {
    console.error('Email send error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
