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

// ─── HTML REPORT TEMPLATE ────────────────────────────────────────────────────
const HPL_REPORT_HTML = `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
  <head>
    <meta charset="utf-8">
    <meta content="width=device-width, initial-scale=1.0" name="viewport">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <meta name="x-apple-disable-message-reformatting">
    <title>HPL Daily Sports Report | Hostel VIT Bhopal</title>
    <style>
      html,body{margin:0!important;padding:0!important;width:100%!important;background:#06121c;}
      body,table,td,p,a{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}
      table{border-spacing:0!important;border-collapse:collapse!important;}
      img{border:0;outline:none;text-decoration:none;}
      a{text-decoration:none;}
      .wrapper{width:100%;background:#06121c;}
      .container{width:700px;max-width:700px;}
      .rank-wrap{overflow-x:auto;}
      .rank-table{min-width:700px;}
      .rank-table th{font-family:Arial,Helvetica,sans-serif;font-size:10px;line-height:14px;font-weight:800;color:#49e7ff;background:#0a2633;padding:12px 7px;border-bottom:1px solid #163746;text-align:center;white-space:nowrap;}
      .rank-table td{font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:16px;color:#dce7ef;background:#091721;padding:11px 7px;border-bottom:1px solid #142a38;text-align:center;white-space:nowrap;}
      .rank-table .rank{font-weight:900;color:#f9c52b;width:38px;}
      .rank-table .house{font-weight:800;text-align:left;min-width:145px;color:#ffffff;}
      .rank-table .house-head{text-align:left;}
      .avatar.c1,.house-badge.c1{background:#16bfdc!important;}
      .calendar-card{background:#102437;border:1px solid #17384a;border-radius:18px;}
      @media screen and (max-width:720px){
        .container{width:100%!important;max-width:100%!important;}
        .pad{padding-left:18px!important;padding-right:18px!important;}
        .hero-title{font-size:34px!important;line-height:38px!important;}
      }
    </style>
  </head>
  <body>
    <center class="wrapper">
      <table border="0" cellpadding="0" cellspacing="0" role="presentation" width="100%" class="wrapper">
        <tr>
          <td class="pad" style="padding: 10px 26px;">
            <table cellspacing="0" role="presentation" width="100%" border="0" cellpadding="0" class="calendar-card" style="border: 1px solid #17384a; border-radius: 18px; background: #102437">
              <tr>
                <td style="padding: 24px 22px;">
                  <div style="font-weight: 900; color: #ffffff; font-family: Arial,Helvetica,sans-serif; font-size: 21px;">📅&nbsp; Hostel Calendar</div>
                  <div style="font-family: Arial,Helvetica,sans-serif; font-size: 12px; color: #b8c8d7; margin-top: 7px;">One place for upcoming hostel sports, events, activities, fixtures and important hostel dates.</div>
                  <div style="padding-top: 16px;">
                    <a target="_blank" href="https://hostel-calendar-vitbhopal.vercel.app/" style="font-weight: 900; border-radius: 999px; color: #06121c!important; display: inline-block; padding: 11px 18px; font-size: 11px; background: #52e7ff; font-family: Arial,Helvetica,sans-serif;">OPEN HOSTEL CALENDAR</a>
                  </div>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td align="center" style="padding: 12px 10px 28px;">
            <table border="0" cellpadding="0" cellspacing="0" role="presentation" width="700" class="container" style="border-radius: 22px; overflow: hidden; background: #06121c">
              <tr>
                <td style="padding: 38px 36px 34px; background: linear-gradient(135deg,#1dc8dd 0%,#1975e3 100%)">
                  <div style="font-weight: 800; letter-spacing: 4px; color: #ffffff; font-family: Arial,Helvetica,sans-serif; font-size: 12px;">HOSTEL PREMIER LEAGUE</div>
                  <div class="hero-title" style="margin-top: 8px; font-family: Arial,Helvetica,sans-serif; font-size: 48px; font-weight: 900; color: #ffffff;">DAILY SPORTS REPORT</div>
                  <div style="color: #ffffff; margin-top: 10px; font-family: Arial,Helvetica,sans-serif; font-size: 14px;">Standings • Match Highlights • Players of the Day</div>
                </td>
              </tr>
              <!-- RANKINGS SECTION -->
              <tr>
                <td class="pad" style="padding: 20px 26px 4px;">
                  <div style="color: #ffffff; font-family: Arial,Helvetica,sans-serif; font-size: 21px; font-weight: 900;">HOUSE RANKINGS | HPL</div>
                </td>
              </tr>
              <tr>
                <td class="pad" style="padding: 10px 26px 22px;">
                  <div class="rank-wrap" style="border: 1px solid #14556a; border-radius: 17px">
                    <table width="100%" border="0" cellpadding="0" cellspacing="0" role="presentation" class="rank-table">
                      <tr>
                        <th>Rank</th><th class="house-head">House</th><th>ESPORTS</th><th>TOTAL POINTS</th>
                      </tr>
                      <tr><td class="rank">#1</td><td class="house">Orsang Leopards</td><td>9</td><td class="num">42</td></tr>
                      <tr><td class="rank">#1</td><td class="house">Arkavati Lions</td><td>11</td><td class="num">42</td></tr>
                    </table>
                  </div>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </center>
  </body>
</html>`;

export async function POST(request: Request) {
  try {
    const { email, accountIndex: rawAccountIndex } = await request.json();

    if (!email) {
      return NextResponse.json({ success: false, error: 'Missing recipient email' }, { status: 400 });
    }

    if (SMTP_ACCOUNTS.length === 0) {
      return NextResponse.json({ success: false, error: 'No SMTP accounts configured.' }, { status: 500 });
    }

    const accountIndex = Math.min(
      Math.max(0, Number.isInteger(rawAccountIndex) ? rawAccountIndex : 0),
      SMTP_ACCOUNTS.length - 1
    );
    const activeAccount = SMTP_ACCOUNTS[accountIndex];

    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: PORT,
      secure: PORT === 465,
      auth: { user: activeAccount.user, pass: activeAccount.pass },
    });

    await transporter.sendMail({
      from: `"Hostel Premier League" <${activeAccount.user}>`,
      to: email,
      subject: 'HPL Daily Sports Report',
      html: HPL_REPORT_HTML,
    });

    return NextResponse.json({ success: true, message: 'Report sent successfully!' });
  } catch (error: any) {
    console.error('Email send error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
