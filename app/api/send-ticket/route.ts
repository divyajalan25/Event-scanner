import { NextResponse } from 'next/server';
import nodemailer from 'nodemailer';

// ─── SMTP ACCOUNT POOL ────────────────────────────────────────────────────────
// Each account sends up to LIMIT emails before the next one takes over.
// ─────────────────────────────────────────────────────────────────────────────
const SMTP_ACCOUNTS = [
  // PRIMARY account
  { user: process.env.SMTP_USER!, pass: process.env.SMTP_PASS! },
  // BACKUP account #1
  { user: process.env.SMTP_USER_2, pass: process.env.SMTP_PASS_2 },
].filter((a): a is { user: string; pass: string } =>
  typeof a.user === 'string' && a.user.length > 0 &&
  typeof a.pass === 'string' && a.pass.length > 0
);

export async function POST(request: Request) {
  try {
    const { email, accountIndex: rawAccountIndex } = await request.json();

    if (!email) {
      return NextResponse.json({ success: false, error: 'Missing recipient email' }, { status: 400 });
    }

    // ── Pick the right SMTP account ───────────────────────────────────────────
    if (SMTP_ACCOUNTS.length === 0) {
      return NextResponse.json(
        { success: false, error: 'No SMTP accounts configured. Check SMTP_USER/SMTP_PASS env vars.' },
        { status: 500 }
      );
    }

    const accountIndex = Math.min(
      Math.max(0, Number.isInteger(rawAccountIndex) ? rawAccountIndex : 0),
      SMTP_ACCOUNTS.length - 1
    );
    const activeAccount = SMTP_ACCOUNTS[accountIndex];

    // Build transporter with the selected account
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: {
        user: activeAccount.user,
        pass: activeAccount.pass,
      },
    });

    const emailHtml = `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
  <head>
    <meta charset="utf-8">
    <meta content="width=device-width, initial-scale=1.0" name="viewport">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <meta name="x-apple-disable-message-reformatting">
    <title>
      HPL Daily Sports Report | Hostel VIT Bhopal
    </title>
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
            .avatar.c2,.house-badge.c2{background:#ed65ad!important;}
            .avatar.c3,.house-badge.c3{background:#31c995!important;}
            .avatar.c4,.house-badge.c4{background:#5872d9!important;}
            .avatar.c5,.house-badge.c5{background:#f18d44!important;}
            .avatar.c6,.house-badge.c6{background:#a35be4!important;}
            .avatar.c7,.house-badge.c7{background:#dc4a57!important;}
            .avatar.c8,.house-badge.c8{background:#1da8a0!important;}
            .avatar.c9,.house-badge.c9{background:#8c76db!important;}
            @media screen and (max-width:720px){
              .container{width:100%!important;max-width:100%!important;}
              .pad{padding-left:18px!important;padding-right:18px!important;}
              .hero-title{font-size:34px!important;line-height:38px!important;}
              .stat-cell{display:block!important;width:100%!important;padding:0 0 10px 0!important;}
              .rank-wrap{overflow-x:auto!important;-webkit-overflow-scrolling:touch;}
              .cta-col{display:block!important;width:100%!important;padding:0 0 10px 0!important;}
            }


      /* Email-safe CTA + calendar helpers */
      .cta-section{background:#102437;border:1px solid #17384a;border-radius:18px;padding:24px 22px;text-align:center;margin:0;}
      .cta-section h2{font-family:Arial,Helvetica,sans-serif;font-size:21px;line-height:28px;font-weight:900;color:#ffffff;margin:0 0 8px;}
      .cta-section p{font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:19px;color:#b8c8d7;margin:0 auto 16px;max-width:520px;}
      .button{display:inline-block;background:#52e7ff;color:#06121c!important;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:16px;font-weight:900;letter-spacing:1px;padding:11px 18px;border-radius:999px;}
      .calendar-card{background:#102437;border:1px solid #17384a;border-radius:18px;}
      .calendar-title{font-family:Arial,Helvetica,sans-serif;font-size:21px;line-height:28px;font-weight:900;color:#ffffff;}
      .calendar-copy{font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:19px;color:#b8c8d7;}
      .calendar-button{display:inline-block;background:#52e7ff;color:#06121c!important;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:16px;font-weight:900;letter-spacing:.8px;padding:11px 18px;border-radius:999px;}
      @media screen and (max-width:720px){
        .calendar-title{font-size:20px!important;line-height:27px!important;}
        .calendar-copy{font-size:12px!important;line-height:19px!important;}
        .button,.calendar-button{display:block!important;}
      }

      @media screen and (max-width:720px){
        .footer-card{width:100%!important;}
        .house-logo{width:62px!important;height:62px!important;}
      }
    </style>
    <meta content="telephone=no,address=no,email=no,date=no,url=no" name="format-detection">
    <!--[if mso]><xml>
    <w:WordDocument xmlns:w="urn:schemas-microsoft-com:office:word">
      <w:DontUseAdvancedTypographyReadingMail/>
    </w:WordDocument>
    </xml><![endif]-->
  
<style id="hpl-mobile-final-v2">
@media only screen and (max-width:600px){

  html,body{
    width:100% !important;
    min-width:0 !important;
    max-width:100% !important;
    margin:0 !important;
    padding:0 !important;
    overflow-x:hidden !important;
    -webkit-text-size-adjust:100% !important;
  }

  .wrap,.container{
    width:100% !important;
    max-width:100% !important;
    margin:0 !important;
  }

  .pad{
    box-sizing:border-box !important;
    padding-left:8px !important;
    padding-right:8px !important;
  }

  .sport-table-wrap{
    width:100% !important;
    max-width:100% !important;
    overflow:hidden !important;
    box-sizing:border-box !important;
  }

  .sport-table-wrap .sport-table{
    display:table !important;
    width:100% !important;
    min-width:0 !important;
    max-width:100% !important;
    table-layout:fixed !important;
    border-collapse:collapse !important;
  }

  .sport-table-wrap .sport-table col{
    width:auto !important;
  }
  .sport-table-wrap .sport-table col:nth-child(1){width:4% !important;}
  .sport-table-wrap .sport-table col:nth-child(2){width:22% !important;}
  .sport-table-wrap .sport-table col:nth-child(n+3){width:4.625% !important;}

  .sport-table-wrap .sport-table td,
  .sport-table-wrap .sport-table th{
    box-sizing:border-box !important;
    max-width:100% !important;
    overflow:hidden !important;
    vertical-align:middle !important;
  }

  .sport-table-wrap .sport-table tr:first-child td{
    padding:9px 4px 6px !important;
  }

  .sport-table td.sport-head{
    font-size:5px !important;
    line-height:5.8px !important;
    padding:3px 1px !important;
    white-space:normal !important;
    word-break:break-word !important;
    overflow-wrap:anywhere !important;
  }

  .sport-table .rank{
    font-size:6px !important;
    line-height:7px !important;
    padding:4px 1px !important;
  }

  .sport-table .house{
    font-size:6.8px !important;
    line-height:8px !important;
    padding:4px 2px !important;
    white-space:normal !important;
    overflow-wrap:anywhere !important;
  }

  .sport-table td:not(.sport-head):not(.house):not(.rank){
    font-size:5.8px !important;
    line-height:7px !important;
    padding:4px 1px !important;
    white-space:nowrap !important;
  }

  .featured-player{
    width:100% !important;
    max-width:100% !important;
    box-sizing:border-box !important;
  }
  .featured-player table{
    width:100% !important;
    max-width:100% !important;
    table-layout:fixed !important;
  }
  .featured-player td{
    box-sizing:border-box !important;
    max-width:100% !important;
  }
  .featured-player td > div,
  .featured-player td span,
  .featured-player p{
    max-width:100% !important;
    overflow-wrap:anywhere !important;
  }
  .featured-player .avatar{
    width:50px !important;
    height:50px !important;
  }
  .featured-player .avatar span{
    line-height:50px !important;
    font-size:17px !important;
  }
  .featured-player .house-badge{
    font-size:8px !important;
    line-height:10px !important;
    padding:5px 7px !important;
  }

  .hero-title{
    font-size:27px !important;
    line-height:31px !important;
  }

  .btn{
    display:block !important;
    width:100% !important;
    max-width:100% !important;
    box-sizing:border-box !important;
    text-align:center !important;
  }

  img{
    max-width:100% !important;
    height:auto !important;
  }
}
</style>


<style id="hpl-rank-table-mobile-final">
@media only screen and (max-width:600px){

  html,body{
    width:100% !important;
    max-width:100% !important;
    min-width:0 !important;
    margin:0 !important;
    padding:0 !important;
    overflow-x:hidden !important;
  }

  .wrap,.container{
    width:100% !important;
    max-width:100% !important;
  }

  .pad{
    padding-left:5px !important;
    padding-right:5px !important;
  }

  .rank-wrap{
    width:100% !important;
    max-width:100% !important;
    overflow:hidden !important;
    box-sizing:border-box !important;
  }

  .rank-table{
    display:table !important;
    width:100% !important;
    min-width:0 !important;
    max-width:100% !important;
    table-layout:fixed !important;
    border-collapse:collapse !important;
  }

  .rank-table th,
  .rank-table td{
    box-sizing:border-box !important;
    max-width:100% !important;
    overflow:hidden !important;
    padding-left:1px !important;
    padding-right:1px !important;
  }

  .rank-table th:nth-child(1),
  .rank-table td:nth-child(1){width:4% !important;}

  .rank-table th:nth-child(2),
  .rank-table td:nth-child(2){width:21% !important;}

  .rank-table th:nth-child(n+3),
  .rank-table td:nth-child(n+3){width:4.6875% !important;}

  .rank-table th{
    font-size:4.2px !important;
    line-height:5px !important;
    padding-top:4px !important;
    padding-bottom:4px !important;
    white-space:normal !important;
    word-break:break-word !important;
    overflow-wrap:anywhere !important;
  }

  .rank-table td{
    font-size:5.4px !important;
    line-height:6.5px !important;
    padding-top:4px !important;
    padding-bottom:4px !important;
    white-space:nowrap !important;
  }

  .rank-table .rank{
    font-size:5.5px !important;
    line-height:6.5px !important;
    width:auto !important;
  }

  .rank-table .house{
    min-width:0 !important;
    width:auto !important;
    font-size:6px !important;
    line-height:7px !important;
    white-space:normal !important;
    word-break:normal !important;
    overflow-wrap:anywhere !important;
  }

  .rank-table .num{
    font-size:5.4px !important;
    line-height:6.5px !important;
  }
}
</style>


<style>
@media only screen and (max-width:600px){
  html,body{width:100%!important;margin:0!important;padding:0!important;overflow-x:hidden!important;}
  .container{width:100%!important;max-width:100%!important;}
  .pad{padding-left:16px!important;padding-right:16px!important;}
  .hero-title{font-size:32px!important;line-height:36px!important;}
  .hero-subtitle{font-size:14px!important;line-height:20px!important;}
  .rank-wrap{width:100%!important;max-width:100%!important;overflow-x:auto!important;-webkit-overflow-scrolling:touch!important;display:block!important;}
  .rank-table{width:900px!important;min-width:900px!important;table-layout:auto!important;}
  .rank-table th{font-size:10px!important;line-height:13px!important;padding:9px 7px!important;white-space:nowrap!important;}
  .rank-table td{font-size:11px!important;line-height:15px!important;padding:9px 7px!important;white-space:nowrap!important;}
  .rank-table .house{min-width:145px!important;font-size:11px!important;}
  .featured-player{width:100%!important;}
  .featured-player table{width:100%!important;}
  .featured-player .avatar{width:50px!important;height:50px!important;}
  .btn,.button,.calendar-button{display:block!important;width:100%!important;box-sizing:border-box!important;text-align:center!important;}
  img{max-width:100%!important;height:auto!important;}
}
</style>
</head>
  <body>
    <div esd-text="true" class="preheader esd-text" style="font-size: 1px; line-height: 1px; max-height: 0; max-width: 0; opacity: 0; overflow: hidden; color: #06121c; display: none!important">
      HPL Daily Sports Report • House Rankings • Players of the Day • Hostel Calendar
    </div>
    <center class="wrapper">
      <table border="0" cellpadding="0" cellspacing="0" role="presentation" width="100%" class="wrapper">
        <tr>
          <td class="pad" style="padding: 10px 26px 10px 26px">
            <table cellspacing="0" role="presentation" width="100%" border="0" cellpadding="0" class="calendar-card" style="border: 1px solid #17384a; border-radius: 18px; border-collapse: separate!important; background: #102437">
              <tr>
                <td style="padding: 24px 22px">
                  <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0">
                    <tr>
                      <td valign="top">
                        <div esd-text="true" class="esd-text" style="font-weight: 900; color: #ffffff; font-family: Arial,Helvetica,sans-serif; font-size: 21px; line-height: 28px">
                          📅&nbsp; Hostel Calendar
                        </div>
                        <div esd-text="true" class="esd-text" style="font-family: Arial,Helvetica,sans-serif; font-size: 12px; line-height: 19px; color: #b8c8d7; margin-top: 7px">
                          One place for upcoming hostel sports, events, activities, fixtures and important hostel dates.
                        </div>
                        <div esd-text="true" class="esd-text" style="color: #7f9aaa; margin-top: 7px; font-family: Arial,Helvetica,sans-serif; font-size: 11px; line-height: 18px">
                          Check the calendar regularly for the latest schedule and event updates.
                        </div>
                      </td>
                    </tr>
                    <tr>
                      <td align="left" style="padding-top: 16px">
                        <a target="_blank" aria-label="OPEN HOSTEL CALENDAR" href="https://hostel-calendar-vitbhopal.vercel.app/" rel="noopener" style="font-weight: 900; border-radius: 999px; color: #06121c!important; display: inline-block; letter-spacing: .8px; padding: 11px 18px; line-height: 16px; font-size: 11px; background: #52e7ff; font-family: Arial,Helvetica,sans-serif">
                          OPEN HOSTEL CALENDAR
                        </a>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td align="center" style="padding: 12px 10px 28px 10px">
            <table border="0" cellpadding="0" cellspacing="0" role="presentation" width="700" class="container" style="border-radius: 22px; overflow: hidden; width: 700px; max-width: 700px; background: #06121c">
              <!-- HERO -->
              <tr>
                <td style="padding: 38px 36px 34px 36px; background: linear-gradient(135deg,#1dc8dd 0%,#1975e3 100%)">
                  <div esd-text="true" class="esd-text" style="font-weight: 800; letter-spacing: 4px; color: #ffffff; font-family: Arial,Helvetica,sans-serif; font-size: 12px; line-height: 18px">
                    HOSTEL PREMIER LEAGUE
                  </div>
                  <div esd-text="true" class="hero-title esd-text" style="margin-top: 8px; font-family: Arial,Helvetica,sans-serif; font-size: 48px; line-height: 54px; font-weight: 900; color: #ffffff">
                    DAILY SPORTS REPORT
                  </div>
                  <div esd-text="true" class="esd-text" style="color: #ffffff; margin-top: 10px; font-family: Arial,Helvetica,sans-serif; font-size: 14px; line-height: 22px">
                    Standings • Match Highlights • Players of the Day
                  </div>
                </td>
              </tr>

              <!-- RANKINGS -->
              <tr>
                <td class="pad" style="padding: 20px 26px 4px 26px">
                  <table border="0" cellpadding="0" cellspacing="0" role="presentation" width="100%">
                    <tr>
                      <td>
                        <div esd-text="true" class="esd-text" style="color: #ffffff; font-family: Arial,Helvetica,sans-serif; font-size: 21px; line-height: 28px; font-weight: 900">
                          HOUSE RANKINGS | HPL
                        </div>
                      </td>
                      <td align="right">
                        <a href="https://www.hplvitbhopal.site/fixtures-and-results" rel="noopener" target="_blank" aria-label="Live Standings" style="font-family: Arial,Helvetica,sans-serif; font-size: 12px; line-height: 18px; color: #52e7ff">
                          Live Standings
                        </a>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
              <tr>
                <td class="pad" style="padding: 10px 26px 22px 26px">
                  <div class="rank-wrap" style="border: 1px solid #14556a; border-radius: 17px">
                    <table width="100%" border="0" cellpadding="0" cellspacing="0" role="presentation" class="rank-table">
                      <tr>
                        <th>Rank</th>
                        <th class="house-head">House</th>
                        <th>ESPORTS</th>
                        <th>BD BOYS DOUBLE</th>
                        <th>BD GIRLS</th>
                        <th>BD GIRLS SINGLE</th>
                        <th>BB BOYS</th>
                        <th>BB GIRLS</th>
                        <th>GC BOYS</th>
                        <th>GC GIRLS</th>
                        <th>CHESS B</th>
                        <th>CHESS G</th>
                        <th>CARROM</th>
                        <th>TT GIRLS</th>
                        <th>BD BOYS SINGLE</th>
                        <th>CUBE B</th>
                        <th>CUBE G</th>
                        <th>TOTAL POINTS</th>
                      </tr>
                      <tr>
                        <td class="rank">#1</td>
                        <td class="house">Orsang Leopards</td>
                        <td class="num">9</td>
                        <td class="num">4</td>
                        <td class="num">0</td>
                        <td class="num">0</td>
                        <td class="num">0</td>
                        <td class="num">0</td>
                        <td class="num">4</td>
                        <td class="num">6</td>
                        <td class="num">3</td>
                        <td class="num">2</td>
                        <td class="num">0</td>
                        <td class="num">4</td>
                        <td class="num">6</td>
                        <td class="num">1</td>
                        <td class="num">3</td>
                        <td class="num">42</td>
                      </tr>
                      <tr>
                        <td class="rank">#1</td>
                        <td class="house">Arkavati Lions</td>
                        <td class="num">11</td>
                        <td class="num">2</td>
                        <td class="num">2</td>
                        <td class="num">2</td>
                        <td class="num">0</td>
                        <td class="num">8</td>
                        <td class="num">7</td>
                        <td class="num">—</td>
                        <td class="num">0</td>
                        <td class="num">0</td>
                        <td class="num">0</td>
                        <td class="num">—</td>
                        <td class="num">6</td>
                        <td class="num">3</td>
                        <td class="num">1</td>
                        <td class="num">42</td>
                      </tr>
                      <tr>
                        <td class="rank">#3</td>
                        <td class="house">Kabini Lynx</td>
                        <td class="num">12</td>
                        <td class="num">6</td>
                        <td class="num">2</td>
                        <td class="num">2</td>
                        <td class="num">6</td>
                        <td class="num">2</td>
                        <td class="num">4</td>
                        <td class="num">—</td>
                        <td class="num">0</td>
                        <td class="num">0</td>
                        <td class="num">0</td>
                        <td class="num">—</td>
                        <td class="num">2</td>
                        <td class="num">2</td>
                        <td class="num">0</td>
                        <td class="num">38</td>
                      </tr>
                      <tr>
                        <td class="rank">#4</td>
                        <td class="house">Shimsha Panthers</td>
                        <td class="num">9</td>
                        <td class="num">4</td>
                        <td class="num">0</td>
                        <td class="num">0</td>
                        <td class="num">2</td>
                        <td class="num">8</td>
                        <td class="num">3</td>
                        <td class="num">2</td>
                        <td class="num">0</td>
                        <td class="num">0</td>
                        <td class="num">0</td>
                        <td class="num">0</td>
                        <td class="num">6</td>
                        <td class="num">3</td>
                        <td class="num">0</td>
                        <td class="num">37</td>
                      </tr>
                      <tr>
                        <td class="rank">#5</td>
                        <td class="house">Tons Tigers</td>
                        <td class="num">12</td>
                        <td class="num">0</td>
                        <td class="num">4</td>
                        <td class="num">2</td>
                        <td class="num">6</td>
                        <td class="num">—</td>
                        <td class="num">4</td>
                        <td class="num">2</td>
                        <td class="num">0</td>
                        <td class="num">1</td>
                        <td class="num">0</td>
                        <td class="num">0</td>
                        <td class="num">0</td>
                        <td class="num">5</td>
                        <td class="num">0</td>
                        <td class="num">36</td>
                      </tr>
                      <tr>
                        <td class="rank">#6</td>
                        <td class="house">Harangi Jaguars</td>
                        <td class="num">10</td>
                        <td class="num">6</td>
                        <td class="num">0</td>
                        <td class="num">0</td>
                        <td class="num">2</td>
                        <td class="num">4</td>
                        <td class="num">4</td>
                        <td class="num">2</td>
                        <td class="num">0</td>
                        <td class="num">0</td>
                        <td class="num">0</td>
                        <td class="num">2</td>
                        <td class="num">0</td>
                        <td class="num">0</td>
                        <td class="num">2</td>
                        <td class="num">32</td>
                      </tr>
                      <tr>
                        <td class="rank">#7</td>
                        <td class="house">Ken Cheetahs</td>
                        <td class="num">11</td>
                        <td class="num">0</td>
                        <td class="num">2</td>
                        <td class="num">2</td>
                        <td class="num">0</td>
                        <td class="num">—</td>
                        <td class="num">8</td>
                        <td class="num">—</td>
                        <td class="num">0</td>
                        <td class="num">0</td>
                        <td class="num">3</td>
                        <td class="num">—</td>
                        <td class="num">2</td>
                        <td class="num">3</td>
                        <td class="num">0</td>
                        <td class="num">31</td>
                      </tr>
                    </table>
                  </div>
                </td>
              </tr>
              <!-- PLAYERS -->
              <tr>
                <td class="pad" style="padding: 0 26px 4px 26px">
                  <div esd-text="true" class="esd-text" style="line-height: 28px; font-weight: 900; color: #ffffff; font-family: Arial,Helvetica,sans-serif; font-size: 21px">
                    PLAYERS OF THE DAY | HPL
                  </div>
                </td>
              </tr>
              <tr>
                <td class="pad" style="padding: 10px 26px 18px 26px">
                  <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0">
                    <tr>
                      <td style="padding: 0 0 12px 0">
                        <table cellspacing="0" role="presentation" width="100%" border="0" cellpadding="0" style="border-collapse: separate!important; background: #102437; border-radius: 16px">
                          <tr>
                            <td width="64" valign="middle" style="padding: 14px 0 14px 14px">
                              <div class="avatar c1" style="border-radius: 50%; overflow: hidden; text-align: center; background: #17384a; width: 62px; height: 62px">
                                <span style="color: #ffffff; display: block; font-family: Arial,Helvetica,sans-serif; font-size: 22px; font-weight: 800; line-height: 62px">KS</span>
                              </div>
                            </td>
                            <td valign="middle" style="padding: 14px 10px 14px 12px">
                              <div style="font-family: Arial,Helvetica,sans-serif; font-size: 16px; line-height: 22px; font-weight: 800; color: #ffffff">
                                <p>Kushagra Saxena</p>
                              </div>
                              <div style="font-size: 12px; line-height: 18px; color: #b6c7d8; font-family: Arial,Helvetica,sans-serif">
                                <p>Badminton Singles Boys · 24BCE11051</p>
                              </div>
                            </td>
                            <td valign="middle" width="118" align="right" style="padding: 14px 14px 14px 4px">
                              <span class="house-badge c1" style="font-weight: 800; color: #ffffff; display: inline-block; padding: 7px 12px; border-radius: 999px; font-family: Arial,Helvetica,sans-serif; font-size: 11px; line-height: 14px">Ken Cheetahs</span>
                            </td>
                          </tr>
                        </table>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <!-- FOOTER -->
        <tr>
          <td class="pad" style="padding: 10px 26px 10px 26px">
            <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="border-collapse: separate!important; background: #102437; border: 1px solid #17384a; border-radius: 18px">
              <tr>
                <td style="padding: 24px 22px">
                  <div esd-text="true" class="esd-text" style="line-height: 28px; font-weight: 900; color: #ffffff; font-family: Arial,Helvetica,sans-serif; font-size: 21px">
                    🔗&nbsp; Useful Links
                  </div>
                  <div esd-text="true" class="esd-text" style="margin-top: 6px; font-family: Arial,Helvetica,sans-serif; font-size: 12px; line-height: 19px; color: #b8c8d7">
                    Quick access to HPL fixtures, results, official pages and hostel updates.
                  </div>
                  <table cellspacing="0" role="presentation" width="100%" border="0" cellpadding="0" style="margin-top: 16px; border-collapse: separate!important">
                    <tr>
                      <td style="padding: 0 0 10px 0">
                        <a rel="noopener" target="_blank" aria-label="Fixtures &amp; Results" href="https://www.hplvitbhopal.site/fixtures-and-results" style="line-height: 18px; font-family: Arial,Helvetica,sans-serif; background: #091721; padding: 12px 14px; border: 1px solid #17384a; font-weight: 800; font-size: 12px; color: #52e7ff!important; border-radius: 12px; display: block">
                          Fixtures &amp; Results
                        </a>
                      </td>
                    </tr>
                    <tr>
                      <td style="padding: 0 0 10px 0">
                        <a target="_blank" aria-label="HPL Website" href="https://hplvitbhopal.site/" rel="noopener" style="line-height: 18px; border: 1px solid #17384a; font-size: 12px; display: block; font-weight: 800; color: #52e7ff!important; padding: 12px 14px; border-radius: 12px; font-family: Arial,Helvetica,sans-serif; background: #091721">
                          HPL Website
                        </a>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </center>
  </body>
</html>`;

    await transporter.sendMail({
      from: `"Hostel Premier League" <${activeAccount.user}>`,
      to: email,
      subject: `HPL Daily Sports Report`,
      html: emailHtml,
    });

    return NextResponse.json({ success: true, message: 'HPL Daily Sports Report email sent successfully!' });
  } catch (error: any) {
    console.error('Email send error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
