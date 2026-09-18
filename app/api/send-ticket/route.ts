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
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>HPL Daily — Day 4</title>
<style>
  html,body{
    margin:0!important;padding:0!important;width:100%!important;
    -webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;
    font-family:Arial,Helvetica,sans-serif;
    background:#eef4fc;color:#12233f;
  }
  html{color-scheme:light;}
  body{min-width:100%!important;}
  table{border-collapse:collapse;border-spacing:0;}
  img{border:0;display:block;max-width:100%;height:auto;}
  a{text-decoration:none;}
  .shell{width:100%;background:#eef4fc;}
  .mail{width:680px;max-width:680px;background:#ffffff;overflow:hidden;}
  .pad{padding-left:34px;padding-right:34px;}
  .hero{background:linear-gradient(160deg,#eaf2ff 0%,#dcebff 55%,#cfe3ff 100%);}
  .heroBig,.storyBig{font-family:Georgia,'Times New Roman',serif;}
  .playerName{overflow-wrap:anywhere;word-break:normal;}
  .house-row{width:100%;table-layout:fixed;}
  .cta{
    display:inline-block!important;
    min-height:18px;
    box-sizing:border-box;
  }

  /* ===== FORCE LIGHT THEME — never let the client's dark mode touch this email ===== */
  /* Outlook.com / Yahoo / some Android clients flag dark mode with these attributes on <html>/<body> */
  [data-ogsc] body,[data-ogsb] body,[data-ogsc] .shell,[data-ogsb] .shell{background:#eef4fc!important;color:#12233f!important;}
  [data-ogsc] .mail,[data-ogsb] .mail{background:#ffffff!important;}
  [data-ogsc] .hero,[data-ogsb] .hero{background:#dcebff!important;}
  [data-ogsc] *,[data-ogsb] *{color:inherit!important;}

  /* Apple Mail / Gmail app / Outlook mobile: reassert every exact color if the OS is in dark mode */
  @media (prefers-color-scheme: dark){
    html,body{background:#eef4fc!important;color:#12233f!important;}
    .shell{background:#eef4fc!important;}
    .mail{background:#ffffff!important;}
    .hero{background:#dcebff!important;background-image:linear-gradient(160deg,#eaf2ff 0%,#dcebff 55%,#cfe3ff 100%)!important;}
    .pad{background:#ffffff!important;}
    table,td,div,span,a{background-color:inherit;}
    [style*="background:#eef4fc"]{background:#eef4fc!important;}
    [style*="background:#ffffff"],[style*="background-color:#ffffff"]{background:#ffffff!important;}
    [style*="background:#dcebff"],[style*="background-color:#dcebff"]{background:#dcebff!important;}
    [style*="background:#eaf2ff"]{background:#eaf2ff!important;}
    [style*="background:#f2c94c"]{background:#f2c94c!important;}
    [style*="background:#27ae60"]{background:#27ae60!important;}
    [style*="background:#eb5757"]{background:#eb5757!important;}
    [style*="background:#a9c9f2"]{background:#a9c9f2!important;}
    [style*="background:#dbe6f5"]{background:#dbe6f5!important;}
    [style*="background:#b9d3f5"]{background:#b9d3f5!important;}
    [style*="color:#12233f"]{color:#12233f!important;}
    [style*="color:#0d1b33"]{color:#0d1b33!important;}
    [style*="color:#1565c0"]{color:#1565c0!important;}
    [style*="color:#27ae60"]{color:#27ae60!important;}
    [style*="color:#eb5757"]{color:#eb5757!important;}
    [style*="color:#f2994a"]{color:#f2994a!important;}
    [style*="color:#c99a1c"]{color:#c99a1c!important;}
    [style*="color:#2d5fa8"]{color:#2d5fa8!important;}
    [style*="color:#2f80ed"]{color:#2f80ed!important;}
    [style*="color:#8e44ad"]{color:#8e44ad!important;}
    [style*="color:#3c5170"]{color:#3c5170!important;}
    [style*="color:#465872"]{color:#465872!important;}
    [style*="color:#5b6b82"]{color:#5b6b82!important;}
    [style*="color:#6c7c94"]{color:#6c7c94!important;}
    [style*="color:#33445e"]{color:#33445e!important;}
    [style*="border:1px solid #a9c9f2"],[style*="border-color:#a9c9f2"]{border-color:#a9c9f2!important;}
    [style*="border-bottom:1px solid #dbe6f5"],[style*="border-top:1px solid #dbe6f5"]{border-color:#dbe6f5!important;}
    [style*="border-bottom:1px solid #cddcf2"]{border-color:#cddcf2!important;}
  }

  @media(max-width:700px){
    .shell{width:100%!important;}
    .mail{width:100%!important;max-width:100%!important;}
    .pad{padding-left:18px!important;padding-right:18px!important;}
    .hero{padding:27px 18px 24px!important;}
    .heroBig{font-size:38px!important;line-height:39px!important;letter-spacing:-.6px!important;}
    .storyBig{font-size:26px!important;line-height:31px!important;}
    .scoreBig{font-size:42px!important;}
    .playerName{font-size:14px!important;line-height:18px!important;padding-right:8px!important;}
    .rankName{font-size:12px!important;}
    .cta{
      display:block!important;width:100%!important;text-align:center!important;
      padding:12px 10px!important;
    }
    .house-row td{padding-left:8px!important;padding-right:8px!important;}
    .hero table{margin-top:20px!important;}
  }

  @media(max-width:390px){
    .pad{padding-left:15px!important;padding-right:15px!important;}
    .hero{padding-left:15px!important;padding-right:15px!important;}
    .heroBig{font-size:34px!important;line-height:36px!important;}
    .storyBig{font-size:24px!important;line-height:29px!important;}
    .playerName{font-size:13px!important;}
    .hero [style*="letter-spacing:3px"]{letter-spacing:2px!important;}
  }

  @media(prefers-reduced-motion:reduce){
    *{animation:none!important;transition:none!important;}
  }
</style>
</head>
<body bgcolor="#eef4fc" style="margin:0;padding:0;">
<table role="presentation" width="100%" class="shell" cellpadding="0" cellspacing="0">
<tr><td align="center" style="padding:14px 8px 28px">

<table role="presentation" width="680" class="mail" cellpadding="0" cellspacing="0">

<!-- HERO -->
<tr><td class="hero" style="padding:36px 34px 32px;background:linear-gradient(160deg,#eaf2ff 0%,#dcebff 55%,#cfe3ff 100%);background-color:#dcebff">
  <div style="font-size:10px;letter-spacing:3px;font-weight:700;color:#1565c0">HOSTEL PREMIER LEAGUE</div>
  <div class="heroBig" style="font-family:Georgia,'Times New Roman',serif;font-size:50px;line-height:52px;font-weight:700;letter-spacing:-0.5px;margin-top:9px;color:#0d1b33">The action continues.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:25px">
  <tr>
    <td><div style="height:1px;background:#b9d3f5"></div></td>
    <td width="95" align="right"><span style="display:inline-block;background:#ffffff;border:1px solid #a9c9f2;border-radius:20px;padding:5px 12px;font-size:11px;font-weight:800;letter-spacing:2px;color:#1565c0">DAY 04</span></td>
  </tr>
  </table>
  <div style="font-size:13px;line-height:21px;color:#3c5170;margin-top:18px">
    The competition is heating up.<br>
    <span style="color:#12233f">Here’s what stood out today — no scoreboard, just bragging rights.</span>
  </div>
</td></tr>

<!-- PLAYERS -->
<tr><td class="pad" style="padding-top:10px;padding-bottom:28px;background:#ffffff">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
  <tr>
    <td><div style="font-family:Georgia,'Times New Roman',serif;font-size:23px;font-weight:700;color:#12233f">Players of the day</div>
    <div style="font-size:11px;color:#5b6b82;margin-top:4px">The names worth knowing from today.</div></td>
  </tr>
  </table>

  <div style="margin-top:17px;border-top:1px solid #dbe6f5">

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="house-row" style="border-bottom:1px solid #dbe6f5">
  <tr>
  <td width="4" style="background:#f2c94c;padding:0"></td>
  <td style="padding:15px 0 15px 14px"><div class="playerName" style="font-size:15px;font-weight:900;color:#12233f">Jasleen Kaur Rai</div><div style="font-size:11px;color:#6c7c94;margin-top:3px">Badminton, Girls' Singles</div></td>
  <td align="right" style="padding:15px 0"><div style="font-size:9px;letter-spacing:1px;color:#c99a1c;font-weight:800">ARKAVATI</div></td></tr>
  </table>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="house-row" style="border-bottom:1px solid #dbe6f5">
  <tr>
  <td width="4" style="background:#27ae60;padding:0"></td>
  <td style="padding:15px 0 15px 14px"><div class="playerName" style="font-size:15px;font-weight:900;color:#12233f">Ganga Singh &amp; Aadittya Deouskar</div><div style="font-size:11px;color:#6c7c94;margin-top:3px">Badminton, Boys' Doubles</div></td>
  <td align="right" style="padding:15px 0"><div style="font-size:9px;letter-spacing:1px;color:#27ae60;font-weight:800">HARANGI</div></td></tr>
  </table>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="house-row" style="border-bottom:1px solid #dbe6f5">
  <tr>
  <td width="4" style="background:#f2c94c;padding:0"></td>
  <td style="padding:15px 0 15px 14px"><div class="playerName" style="font-size:15px;font-weight:900;color:#12233f">Shreya Bhardwaj</div><div style="font-size:11px;color:#6c7c94;margin-top:3px">Basketball, Girls'</div></td>
  <td align="right" style="padding:15px 0"><div style="font-size:9px;letter-spacing:1px;color:#c99a1c;font-weight:800">ARKAVATI</div></td></tr>
  </table>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="house-row" style="border-bottom:1px solid #dbe6f5">
  <tr>
  <td width="4" style="background:#eb5757;padding:0"></td>
  <td style="padding:15px 0 15px 14px"><div class="playerName" style="font-size:15px;font-weight:900;color:#12233f">Hanu Singh Choudhary</div><div style="font-size:11px;color:#6c7c94;margin-top:3px">Basketball, Boys'</div></td>
  <td align="right" style="padding:15px 0"><div style="font-size:9px;letter-spacing:1px;color:#eb5757;font-weight:800">KEN</div></td></tr>
  </table>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="house-row">
  <tr>
  <td width="4" style="background:#27ae60;padding:0"></td>
  <td style="padding:15px 0 15px 14px"><div class="playerName" style="font-size:15px;font-weight:900;color:#12233f">Dipansh Bareja</div><div style="font-size:11px;color:#6c7c94;margin-top:3px">Gully Cricket, Boys'</div></td>
  <td align="right" style="padding:15px 0"><div style="font-size:9px;letter-spacing:1px;color:#27ae60;font-weight:800">HARANGI</div></td></tr>
  </table>
  </div>
</td></tr>

<!-- HIGHLIGHTS STORY -->
<tr><td class="pad" style="padding-top:4px;padding-bottom:30px;background:#ffffff">
  <div class="storyBig" style="font-family:Georgia,'Times New Roman',serif;font-size:26px;line-height:31px;font-weight:700;color:#12233f">A day of competition.</div>
  <div style="font-size:13px;line-height:22px;color:#465872;margin-top:11px">
    Badminton, basketball and gully cricket brought another round of house-vs-house action.
  </div>
  <div style="font-size:13px;line-height:22px;color:#465872;margin-top:13px">
    Individual performances are beginning to shape the bigger story — and the house race is packed tighter than the mess hall at dinnertime.
  </div>
</td></tr>

<!-- HOUSE RACE -->
<tr><td style="background:#eaf2ff;color:#12233f;padding:28px 34px">
  <div style="font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:32px;font-weight:700">Who owns the top?</div>
  <div style="font-size:11px;color:#5b6b82;margin-top:5px">Where every house stands after today’s action.</div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px">
    <tr><td style="padding:10px 10px;background:#ffffff;border-bottom:1px solid #cddcf2;font-size:12px;font-weight:800;color:#12233f">01&nbsp;&nbsp;<span style="color:#8e44ad">●</span>&nbsp; Kabini Lynx</td></tr>
    <tr><td style="padding:8px 10px;border-bottom:1px solid #cddcf2;font-size:11px;color:#465872">02&nbsp;&nbsp;<span style="color:#27ae60">●</span>&nbsp; Harangi Jaguars</td></tr>
    <tr><td style="padding:8px 10px;border-bottom:1px solid #cddcf2;font-size:11px;color:#465872">03&nbsp;&nbsp;<span style="color:#f2994a">●</span>&nbsp; Tons Tigers</td></tr>
    <tr><td style="padding:8px 10px;border-bottom:1px solid #cddcf2;font-size:11px;color:#465872">04&nbsp;&nbsp;<span style="color:#f2c94c">●</span>&nbsp; Arkavati Lions</td></tr>
    <tr><td style="padding:8px 10px;border-bottom:1px solid #cddcf2;font-size:11px;color:#465872">05&nbsp;&nbsp;<span style="color:#eb5757">●</span>&nbsp; Ken Cheetahs</td></tr>
    <tr><td style="padding:8px 10px;border-bottom:1px solid #cddcf2;font-size:11px;color:#465872">06&nbsp;&nbsp;<span style="color:#2d5fa8">●</span>&nbsp; Orsang Leopards</td></tr>
    <tr><td style="padding:8px 10px;font-size:11px;color:#465872">07&nbsp;&nbsp;<span style="color:#2f80ed">●</span>&nbsp; Shimsha Panthers</td></tr>
  </table>
</td></tr>

<!-- NEXT UP -->
<tr><td class="pad" style="padding-top:28px;padding-bottom:30px;background:#ffffff">
  <div style="font-family:Georgia,'Times New Roman',serif;font-size:23px;font-weight:700;color:#12233f">Who’s playing next?</div>
  <div style="font-size:13px;line-height:22px;color:#465872;margin-top:9px">
    Check the latest fixtures and results before the next round begins.
  </div>
  <div style="margin-top:17px">
    <a href="https://www.hplvitbhopal.site/fixtures-and-results" target="_blank" class="cta" style="display:inline-block;border:1px solid #1565c0;padding:11px 14px;font-size:10px;letter-spacing:1.5px;font-weight:900;color:#1565c0">VIEW FIXTURES &amp; RESULTS →</a>
  </div>
</td></tr>

<!-- CALENDAR -->
<tr><td class="pad" style="padding-top:24px;padding-bottom:28px;background:#eaf2ff">
  <div style="font-size:9px;letter-spacing:2.5px;color:#1565c0;font-weight:900">MORE AROUND THE HOSTEL</div>
  <div style="font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:700;margin-top:6px;color:#12233f">Hostel calendar</div>
  <div style="font-size:12px;line-height:20px;color:#465872;margin-top:8px">Sports. Events. Activities.<br>Everything happening around the hostel.</div>
  <div style="margin-top:15px">
    <a href="https://hostel-calendar-vitbhopal.vercel.app/" target="_blank" style="font-size:10px;letter-spacing:1.5px;font-weight:900;color:#1565c0">OPEN CALENDAR</a>
  </div>
</td></tr>

<!-- FOOTER -->
<tr><td class="pad" style="padding-top:8px;padding-bottom:28px;background:#ffffff">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding-top:6px">
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto 14px"><tr>
      <td style="padding:0 7px"><img src="https://edbjbvz.stripocdn.email/content/guids/converter-img-c0846b2c-d44b-48f5-a266-1e39ba8801ee/images/image07d64a1d90014cba904e713e875ae411.png" width="46" height="46" alt="Hostel Administrative Council" style="display:block;border-radius:50%;width:46px;height:46px"></td>
      <td style="padding:0 7px"><img src="https://edbjbvz.stripocdn.email/content/guids/converter-img-29092b96-4b70-4a3a-8b9c-1a812924b117/images/image41051f97d1ae4a2bbb6c32e001a49f1c.png" width="46" height="46" alt="Hostel Premier League" style="display:block;border-radius:50%;width:46px;height:46px"></td>
    </tr></table>
    <div style="font-size:13px;line-height:20px;color:#465872;margin-bottom:18px">See you at the next match-up. Go make some noise for your house.</div>
    <div style="font-size:12px;letter-spacing:2.5px;font-weight:900;color:#12233f">HOSTEL PREMIER LEAGUE</div>
    <div style="font-size:10px;letter-spacing:1.5px;color:#1565c0;font-weight:700;margin-top:5px">BUILT FOR CHAMPIONS</div>

    <div style="height:1px;background:#dbe6f5;margin:20px 0"></div>

    <div style="font-size:9px;letter-spacing:2px;color:#1565c0;font-weight:900;margin-bottom:10px">FIND US</div>
    <div style="text-align:center">
      <a href="https://www.hplvitbhopal.site/" target="_blank" style="display:inline-block;border:1px solid #a9c9f2;border-radius:20px;padding:7px 14px;margin:3px;font-size:10px;letter-spacing:1px;font-weight:800;color:#1565c0">HPL WEBSITE</a>
      <a href="https://www.instagram.com/" target="_blank" style="display:inline-block;border:1px solid #a9c9f2;border-radius:20px;padding:7px 14px;margin:3px;font-size:10px;letter-spacing:1px;font-weight:800;color:#1565c0">HPL INSTAGRAM</a>
      <a href="https://www.instagram.com/" target="_blank" style="display:inline-block;border:1px solid #a9c9f2;border-radius:20px;padding:7px 14px;margin:3px;font-size:10px;letter-spacing:1px;font-weight:800;color:#1565c0">HOSTEL INSTAGRAM</a>
    </div>

    <div style="height:1px;background:#dbe6f5;margin:20px 0"></div>

    <div style="font-size:10px;font-weight:800;letter-spacing:.5px;color:#33445e">HOSTEL ADMINISTRATIVE COUNCIL</div>
    <div style="font-size:9px;color:#5b6b82;margin-top:2px">VIT Bhopal University</div>
  </td></tr></table>
</td></tr>

</table>
</td></tr>
</table>
</body>
</html>
`;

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
