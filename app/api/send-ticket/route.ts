import { NextResponse } from 'next/server';
import nodemailer from 'nodemailer';

export async function POST(request: Request) {
  try {
    const { name, email, registrationNumber, qrCodeDataUrl } = await request.json();

    if (!email || !registrationNumber || !qrCodeDataUrl) {
      return NextResponse.json({ success: false, error: 'Missing required fields' }, { status: 400 });
    }

    // Configure your custom SMTP transporter using host, port, user, and pass
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: Number(process.env.SMTP_PORT) === 465, // true if port is 465 (SSL), false for 587 (TLS)
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });

    // Bulletproof HTML email template with inline styles
    const emailHtml = `
      <!DOCTYPE html>
<html lang="en">
  <head>
    <title>
      MISTER &amp; MISS — BATCH EDITION 2026
    </title>
    <meta charset="UTF-8">
    <meta content="width=device-width, initial-scale=1.0" name="viewport">
    <meta content="IE=edge" http-equiv="X-UA-Compatible">
    <style>
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        width: 100% !important;
        min-width: 100% !important;
        background-color: #050505 !important;
      }

      body {
        font-family: Arial, Helvetica, sans-serif;
        -webkit-text-size-adjust: 100%;
        -ms-text-size-adjust: 100%;
      }

      table {
        border-collapse: collapse !important;
        border-spacing: 0 !important;
        mso-table-lspace: 0pt;
        mso-table-rspace: 0pt;
      }

      td {
        padding: 0;
        mso-line-height-rule: exactly;
      }

      img {
        border: 0;
        outline: none;
        text-decoration: none !important;
        display: block;
        height: auto;
        max-width: 100%;
        -ms-interpolation-mode: bicubic;
      }

      a {
        text-decoration: none !important;
      }

      .email-container {
        width: 600px;
        max-width: 600px;
      }

      .poster-img {
        display: block !important;
        width: 100% !important;
        max-width: 546px !important;
        height: auto !important;
        border: 0 !important;
        outline: none !important;
      }

      .qr-img {
        display: block !important;
        width: 220px !important;
        max-width: 220px !important;
        height: auto !important;
        border: 0 !important;
        outline: none !important;
      }

      @media only screen and (max-width: 600px) {
        .email-container {
          width: 100% !important;
          max-width: 100% !important;
        }

        .mobile-padding {
          padding-left: 20px !important;
          padding-right: 20px !important;
        }

        .hero-title {
          font-size: 36px !important;
          line-height: 43px !important;
        }

        .hero-subtitle {
          font-size: 16px !important;
          line-height: 24px !important;
        }

        .section-title {
          font-size: 25px !important;
          line-height: 31px !important;
        }

        .qr-img {
          width: 220px !important;
          max-width: 220px !important;
        }
      }

      @media screen and (min-width: 601px) {
        .desktop-only {
          display: block !important;
        }
      }
    </style>

    <!--[if mso]>
  <style>
    body, table, td, div, p, a {
      font-family: Arial, Helvetica, sans-serif !important;
    }
  </style>
  <![endif]-->

  </head>
  <body>

    <!-- PREHEADER -->
    <div esd-text="true" class="esd-text" style="display: none; max-height: 0; overflow: hidden; opacity: 0; color: transparent; font-size: 1px; line-height: 1px">
      Your official digital entry pass for MISTER &amp; MISS — BATCH EDITION 2026.
    </div>

    <!-- OUTER BACKGROUND -->
    <table border="0" cellpadding="0" cellspacing="0" role="presentation" width="100%" style="width: 100%; background-color: #050505">
      <tr>
        <td align="center" style="background-color: #050505">

          <!-- MAIN CONTAINER -->
          <table border="0" cellpadding="0" cellspacing="0" role="presentation" width="600" class="email-container" style="width: 600px; max-width: 600px; background-color: #0b0b0b">

            <!-- POSTER -->
            <tr>
              <td align="center" style="padding: 16px 18px 0; background-color: #050505">
                <table border="0" cellpadding="0" cellspacing="0" role="presentation" width="100%" style="width: 100%; max-width: 564px; background-color: #101010; border: 1px solid #2b2b2b">
                  <tr>
                    <td align="center" style="padding: 8px; background-color: #101010">
                      <a href="https://www.hplvitbhopal.site/" target="_blank" style="display: block; text-decoration: none !important; line-height: 0">
                        <img alt="MISTER &amp; MISS — BATCH EDITION 2026 Official Poster" src="https://fystfvy.stripocdn.email/content/guids/CABINET_b8583a0040855cdc6c4bbafbf370cfe61b9efad0ea5d60ce3d8cb8da7bccfd26/images/djj.png" width="546" class="poster-img" style="display: block; width: 100%; max-width: 546px; height: auto; border: 0; outline: none; border-radius: 10px">
                      </a>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- HEADER -->
            <tr>
              <td align="center" style="padding: 24px 20px 25px; background-color: #101010">
                <div esd-text="true" class="esd-text" style="color: #D4AF37; font-size: 12px; line-height: 18px; letter-spacing: 3px; font-weight: bold">
                  <div esd-text="true" class="esd-text" style="color: #D4AF37; font-size: 12px; line-height: 18px; letter-spacing: 3px; font-weight: bold">HOSTEL ADMINISTRATIVE COUNCIL<br>
                    PRESENTS</div>
                </div>
                <div esd-text="true" class="esd-text" style="color: #ffffff; font-size: 34px; line-height: 42px; font-weight: 900; padding-top: 8px">
                  MISTER &amp; MISS — BATCH EDITION 2026
                </div>
                <div esd-text="true" class="esd-text" style="color: #858585; font-size: 11px; line-height: 17px; letter-spacing: 2px; font-weight: bold; padding-top: 8px">
                  OFFICIAL DIGITAL ENTRY PASS
                </div>
              </td>
            </tr>

            <!-- ORANGE ACCENT -->
            <tr>
              <td style="height: 5px; line-height: 5px; font-size: 0; background-color: #C99A2E">
                &nbsp;
              </td>
            </tr>

            <!-- HERO -->
            <tr>
              <td align="center" esd-text="true" class="esd-text" style="padding: 42px 28px 45px; background-color: #080808">
                <div esd-text="true" class="esd-text" style="color: #E0B84F; font-size: 12px; line-height: 18px; font-weight: bold; letter-spacing: 3px; margin-bottom: 14px">
                  <p>
                    MISTER &amp; MISS&nbsp;&nbsp;•&nbsp;&nbsp;BATCH EDITION 2026
                  </p>
                </div>
                <div esd-text="true" class="hero-title esd-text" style="color: #ffffff; font-size: 42px; line-height: 50px; font-weight: 900; letter-spacing: -1px">
                  YOUR
                </div>
                <div esd-text="true" class="hero-title esd-text" style="color: #ffffff; font-size: 42px; line-height: 50px; font-weight: 900; letter-spacing: -1px">
                  OFFICIAL
                  <br>
                  ENTRY PASS
                </div>
                <div esd-text="true" class="hero-subtitle esd-text" style="color: #f3f3f3; font-size: 18px; line-height: 27px; font-weight: bold; margin-top: 16px">
                  YOUR BATCH. YOUR STAGE. YOUR CROWN.
                </div>
                <p style="color: #a9a9a9; font-size: 14px; line-height: 23px; max-width: 450px; margin: 14px auto 0">
                  Your registration has been successfully confirmed.
                  <br>
                  Keep this email accessible during the event.
                </p>
              </td>
            </tr>

            <!-- WELCOME -->
            <tr>
              <td esd-text="true" class="mobile-padding esd-text" style="padding: 42px 35px 30px; background-color: #101010">
                <div esd-text="true" class="section-title esd-text" style="text-align: center; color: #ffffff; font-size: 28px; line-height: 34px; font-weight: 900">
                  HELLO
                  <span style="color: #D4AF37">
                    ${name}
                  </span>
                </div>
                <p style="color: #b8b8b8; font-size: 15px; line-height: 25px; text-align: center; margin: 16px 0 0">
                  Your official digital entry pass has been generated.
                </p>
              </td>
            </tr>


            <!-- EVENT DETAILS -->
            <tr>
              <td class="mobile-padding" style="padding: 35px 30px 20px; background-color: #101010">
                <div esd-text="true" class="esd-text" style="color: #ffffff; font-size: 24px; line-height: 31px; font-weight: 900; text-align: center; margin-bottom: 20px">
                  EVENT <span style="color: #D4AF37">DETAILS</span>
                </div>
                <table border="0" cellpadding="0" cellspacing="0" role="presentation" width="100%" style="width:100%; background-color:#171717; border:1px solid #303030">
                  <tr>
                    <td style="padding:16px 18px; border-bottom:1px solid #303030">
                      <div style="color:#858585;font-size:10px;letter-spacing:1px;font-weight:bold">DATE</div>
                      <div style="color:#ffffff;font-size:15px;font-weight:bold;margin-top:5px">11 SEPTEMBER 2026 — FRIDAY</div>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:16px 18px; border-bottom:1px solid #303030">
                      <div style="color:#858585;font-size:10px;letter-spacing:1px;font-weight:bold">VENUE</div>
                      <div style="color:#ffffff;font-size:15px;font-weight:bold;margin-top:5px">OPEN AUDITORIUM, VIT BHOPAL</div>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:16px 18px; border-left:3px solid #D4AF37">
                      <div style="color:#858585;font-size:10px;letter-spacing:1px;font-weight:bold">REGISTRATION FEE</div>
                      <div style="color:#D4AF37;font-size:18px;font-weight:900;margin-top:5px">₹61 PER PARTICIPANT</div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- EVENT SCHEDULE -->
            <tr>
              <td class="mobile-padding" style="padding: 20px 30px 38px; background-color:#101010">
                <div esd-text="true" class="esd-text" style="color:#ffffff;font-size:24px;line-height:31px;font-weight:900;text-align:center;margin-bottom:20px">
                  EVENT <span style="color:#D4AF37">SCHEDULE</span>
                </div>
                <table border="0" cellpadding="0" cellspacing="0" role="presentation" width="100%" style="background:#171717;border:1px solid #303030">
                  <tr>
                    <td style="padding:15px 16px;border-bottom:1px solid #303030">
                      <div style="color:#D4AF37;font-size:13px;font-weight:900">6:00 – 7:00 PM</div>
                      <div style="color:#ffffff;font-size:13px;font-weight:bold;margin-top:4px">Music Team Performance &amp; Dance Team Performance</div>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:15px 16px;border-bottom:1px solid #303030">
                      <div style="color:#D4AF37;font-size:13px;font-weight:900">7:30 – 8:30 PM</div>
                      <div style="color:#ffffff;font-size:13px;font-weight:bold;margin-top:4px">Mister &amp; Miss Competition, Winner Announcement</div>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:15px 16px;border-bottom:1px solid #303030">
                      <div style="color:#D4AF37;font-size:13px;font-weight:900">8:30 – 9:45 PM</div>
                      <div style="color:#ffffff;font-size:13px;font-weight:bold;margin-top:4px">DJ Night</div>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:15px 16px">
                      <div style="color:#D4AF37;font-size:13px;font-weight:900">9:45 – 10:00 PM</div>
                      <div style="color:#ffffff;font-size:13px;font-weight:bold;margin-top:4px">Closing &amp; Dispersal</div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- PARTICIPANT DETAILS -->
            <tr>
              <td class="mobile-padding" style="padding: 8px 30px 38px; background-color: #101010">
                <div esd-text="true" class="esd-text" style="color: #ffffff; font-size: 21px; line-height: 28px; font-weight: 900; text-align: center; margin-bottom: 20px">
                  PARTICIPANT
                  <span style="color: #D4AF37">
                    DETAILS
                  </span>
                </div>
                <table border="0" cellpadding="0" cellspacing="0" role="presentation" width="100%" style="width: 100%; background-color: #171717; border: 1px solid #303030">
                  <tr>
                    <td style="padding: 17px 18px; border-bottom: 1px solid #303030">
                      <div esd-text="true" class="esd-text" style="color: #858585; font-size: 10px; line-height: 15px; letter-spacing: 1px; font-weight: bold">
                        NAME
                      </div>
                      <div esd-text="true" class="esd-text" style="color: #ffffff; font-size: 15px; line-height: 22px; font-weight: bold; margin-top: 5px">
                        ${name}
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding: 17px 18px; border-bottom: 1px solid #303030">
                      <div esd-text="true" class="esd-text" style="color: #858585; font-size: 10px; line-height: 15px; letter-spacing: 1px; font-weight: bold">
                        REGISTRATION NUMBER
                      </div>
                      <div esd-text="true" class="esd-text" style="color: #D4AF37; font-size: 16px; line-height: 22px; font-weight: 900; letter-spacing: .5px; margin-top: 5px">
                        ${registrationNumber}
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding: 17px 18px; border-bottom: 1px solid #303030">
                      <div esd-text="true" class="esd-text" style="color: #858585; font-size: 10px; line-height: 15px; letter-spacing: 1px; font-weight: bold">
                        EMAIL ID
                      </div>
                      <div esd-text="true" class="esd-text" style="color: #ffffff; font-size: 14px; line-height: 22px; font-weight: bold; margin-top: 5px; word-break: break-all">
                        ${email}
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding: 17px 18px; border-bottom: 1px solid #303030">
                      <div esd-text="true" class="esd-text" style="color: #858585; font-size: 10px; line-height: 15px; letter-spacing: 1px; font-weight: bold">
                        EVENT
                      </div>
                      <div esd-text="true" class="esd-text" style="color: #ffffff; font-size: 15px; line-height: 22px; font-weight: bold; margin-top: 5px">
                        MISTER &amp; MISS — BATCH EDITION 2026
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding: 17px 18px; border-bottom: 1px solid #303030">
                      <div esd-text="true" class="esd-text" style="color: #858585; font-size: 10px; line-height: 15px; letter-spacing: 1px; font-weight: bold">
                        DATE
                      </div>
                      <div esd-text="true" class="esd-text" style="color: #ffffff; font-size: 15px; line-height: 22px; font-weight: bold; margin-top: 5px">
                        11 SEPTEMBER 2026 — FRIDAY
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding: 17px 18px; border-left: 3px solid #C99A2E">
                      <div esd-text="true" class="esd-text" style="color: #858585; font-size: 10px; line-height: 15px; letter-spacing: 1px; font-weight: bold">
                        VENUE
                      </div>
                      <div esd-text="true" class="esd-text" style="color: #ffffff; font-size: 15px; line-height: 22px; font-weight: bold; margin-top: 5px">
                        OPEN AUDITORIUM, VIT BHOPAL
                      </div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- ENTRY INSTRUCTIONS -->
            <tr>
              <td class="mobile-padding" style="padding: 38px 30px; background-color: #080808; border-top: 1px solid #292929; border-bottom: 1px solid #292929">
                <div esd-text="true" class="esd-text" style="color: #ffffff; font-size: 24px; line-height: 31px; font-weight: 900; text-align: center; margin-bottom: 22px">
                  ENTRY
                  <span style="color: #D4AF37">
                    INSTRUCTIONS
                  </span>
                </div>
                <table border="0" cellpadding="0" cellspacing="0" role="presentation" width="100%">
                  <tr>
                    <td style="background-color: #151515; border: 1px solid #303030; border-left: 4px solid #C99A2E; padding: 22px">
                      <div esd-text="true" class="esd-text" style="color: #ffffff; font-size: 15px; line-height: 22px; font-weight: 800; margin-bottom: 12px">
                        Keep Your Pass Accessible
                      </div>
                      <div esd-text="true" class="esd-text" style="color: #aaa8a4; font-size: 13px; line-height: 22px">
                        <div esd-text="true" class="esd-text" style="color: #aaa8a4; font-size: 13px; line-height: 22px">
                          Your&nbsp;QR&nbsp;Code&nbsp;can be&nbsp;scanned&nbsp;only&nbsp;once&nbsp;!
                          <br>
                          Please keep this email accessible during the event.
                        </div>
                        Your QR code will be scanned at the entry gate. Keep it ready on your phone.
                        <br>
                        Do not share your QR code with another person. It is unique to your registration.
                      </div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <tr>
              <td class="mobile-padding" style="padding: 42px 25px; background-color: #101010">
                <table border="0" cellpadding="0" cellspacing="0" role="presentation" width="100%">
                  <tr>
                    <td align="center" style="background-color: #181818; border: 1px solid #303030; padding: 30px 20px">
                      <div esd-text="true" class="esd-text" style="color: #D4AF37; font-size: 11px; line-height: 17px; font-weight: 900; letter-spacing: 3px; margin-bottom: 10px">
                        SECURE DIGITAL ENTRY
                      </div>
                      <div esd-text="true" class="esd-text" style="color: #ffffff; font-size: 27px; line-height: 34px; font-weight: 900; margin-bottom: 8px">
                        YOUR ENTRY
                        <span style="color: #D4AF37">
                          QR
                        </span>
                      </div>
                      <div esd-text="true" class="esd-text" style="color: #999999; font-size: 12px; line-height: 20px; margin-bottom: 24px">
                        Show this QR code at the entry gate.
                      </div>

                      <!-- ACTUAL QR IMAGE -->
                      <table align="center" border="0" cellpadding="0" cellspacing="0" role="presentation">
                        <tr>
                          <td align="center" style="background-color: #ffffff; padding: 16px; width: 252px; height: 252px">
                            <img alt="Entry QR Code" src="cid:qrCode" width="220" class="qr-img" style="display: block; width: 220px; max-width: 220px; height: auto; border: 0; outline: none; margin: 0 auto">
                          </td>
                        </tr>
                      </table>
                      <div esd-text="true" class="esd-text" style="color: #ffffff; font-size: 15px; line-height: 22px; font-weight: 900; margin-top: 20px">
                        ${name}
                      </div>
                      <div esd-text="true" class="esd-text" style="color: #D4AF37; font-size: 12px; line-height: 18px; font-weight: bold; margin-top: 5px; letter-spacing: .5px">
                        ${registrationNumber}
                      </div>
                      <div esd-text="true" class="esd-text" style="color: #777777; font-size: 10px; line-height: 17px; margin-top: 15px">
                        This QR code is unique to your registration.
                        <br>
                        Do not forward or share it.
                      </div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- FINAL REMINDER -->
            <tr>
              <td align="center" esd-text="true" class="esd-text" style="padding: 40px 30px; background-color: #110E08; border-top: 1px solid #4A3715; border-bottom: 1px solid #4A3715">
                <div esd-text="true" class="esd-text" style="color: #ffffff; font-size: 24px; line-height: 31px; font-weight: 900; margin-bottom: 12px">
                  SEE YOU AT
                  <span style="color: #D4AF37">
                    ENTRY?
                  </span>
                </div>
                <p style="color: #aaa7a5; font-size: 13px; line-height: 22px; max-width: 430px; margin: 0 auto">
                  Keep your VIT Bhopal College ID Card and QR code ready at the entry gate.
                </p>
              </td>
            </tr>

            <!-- IMPORTANT NOTICE -->
            <tr>
              <td class="mobile-padding" style="padding: 35px; background-color: #080808">
                <table border="0" cellpadding="0" cellspacing="0" role="presentation" width="100%">
                  <tr>
                    <td style="border: 1px solid #303030; border-left: 4px solid #C99A2E; padding: 22px; background-color: #151515">
                      <div esd-text="true" class="esd-text" style="margin-bottom: 12px; color: #ffffff; font-size: 15px; line-height: 22px; font-weight: 800">
                        ⚠️ IMPORTANT
                      </div>
                      <div esd-text="true" class="esd-text" style="color: #aaa8a4; font-size: 12px; line-height: 21px">
                        Registration is mandatory for MISTER &amp; MISS — BATCH EDITION 2026.
                        <br>
                        <br>
                        Carry your valid VIT Bhopal Student ID.
                        <br>
                        <br>
                        All attendees must follow university rules.
                        <br>
                        <br>
                        For future hostel events and announcements, regularly check the official Hostel VIT Bhopal Instagram page.
                      </div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- FINAL CTA -->
            <tr>
              <td align="center" style="padding:42px 30px;background-color:#0d0d0d;border-top:1px solid #292929">
                <div style="margin-bottom:10px;color:#ffffff;font-size:23px;line-height:30px;font-weight:900">
                  SEE YOU AT <span style="color:#D4AF37">MISTER &amp; MISS</span>
                </div>
                <div style="color:#85827f;font-size:13px;line-height:20px;margin-bottom:10px">
                  11 SEPTEMBER 2026 • FRIDAY • OPEN AUDITORIUM
                </div>
                <div style="color:#D4AF37;font-size:13px;line-height:20px;font-weight:900">
                  ₹61 PER PARTICIPANT
                </div>
              </td>
            </tr>

            <!-- FOOTER -->
            <tr>
              <td align="center" style="text-align: center; background-color: #050505; border-top: 1px solid #292929; padding: 42px 28px 35px">
                <div esd-text="true" class="esd-text" style="margin-bottom: 10px; color: #D4AF37; font-size: 11px; line-height: 17px; letter-spacing: 2px; font-weight: bold; text-transform: uppercase">
                  REGARDS
                </div>
                <div esd-text="true" class="esd-text" style="color: #d5d5d5; font-size: 13px; line-height: 21px">
                  <p>
                    <strong>
                      Hostel Administrative Council
                    </strong>
                  </p>
                  VIT Bhopal University
                </div>
                <div esd-text="true" class="esd-text" style="line-height: 19px; margin: 22px auto 0; max-width: 470px; color: #858585; font-size: 11px">
                  Kothri Kalan, Bhopal-Indore Highway,
                  <br>
                  Dist. Sehore District, M.P. 466114
                </div>
                <div style="margin-top: 10px">
                  <a href="https://www.vitbhopal.ac.in/" target="_blank" style="font-size: 11px; line-height: 18px; font-weight: bold; color: #D4AF37; text-decoration:none !important">
                    www.vitbhopal.ac.in
                  </a>
                </div>
                <div esd-text="true" class="esd-text" style="background-color: #252525; margin: 25px auto 20px; max-width: 430px; height: 1px; line-height: 1px; font-size: 1px">
                  &nbsp;
                </div>
                <div esd-text="true" class="esd-text" style="margin-bottom: 13px; color: #ffffff; font-size: 11px; line-height: 17px; font-weight: 800; letter-spacing: 1px">
                  FOLLOW US
                </div>
                <div esd-text="true" class="esd-text" style="font-size: 11px; line-height: 24px">
                  <a href="https://facebook.com/VITUnivBhopal" target="_blank" style="color: #858585; text-decoration:none !important">
                    Facebook
                  </a>
                  <span style="color: #454545">
                    &nbsp; | &nbsp;
                  </span>
                  <a href="https://www.instagram.com/hostel.vitb/" target="_blank" style="color: #D4AF37; font-weight: bold; text-decoration:none !important">
                    Instagram
                  </a>
                  <span style="color: #454545">
                    &nbsp; | &nbsp;
                  </span>
                  <a href="https://www.linkedin.com/company/vit-bhopal-university/" target="_blank" style="color: #858585; text-decoration:none !important">
                    LinkedIn
                  </a>
                  <span style="color: #454545">
                    &nbsp; | &nbsp;
                  </span>
                  <a href="https://youtube.com/c/VITBHOPALOfficial" target="_blank" style="color: #858585; text-decoration:none !important">
                    YouTube
                  </a>
                </div>
              </td>
            </tr>
          </table>
          <!-- END MAIN CONTAINER -->

        </td>
      </tr>
    </table>
    <!-- END OUTER BACKGROUND -->

  </body>
</html>
    `;

    // Convert base64 data url into a buffer for Nodemailer inline attachment mapping
    const base64Data = qrCodeDataUrl.replace(/^data:image\/png;base64,/, '');
    const qrBuffer = Buffer.from(base64Data, 'base64');

    await transporter.sendMail({
      from: `"Mister & Miss Event" <${process.env.SMTP_USER}>`,
      to: email,
      subject: `Your Mister & Miss Entry Pass (${registrationNumber})`,
      html: emailHtml,
      attachments: [
        {
          filename: 'qrcode.png',
          content: qrBuffer,
          cid: 'qrCode', // Matches src="cid:qrCode" in your HTML template
        },
      ],
    });

    return NextResponse.json({ success: true, message: 'Email sent successfully!' });
  } catch (error: any) {
    console.error('Email send error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
