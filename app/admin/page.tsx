'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import * as XLSX from 'xlsx';
import QRCode from 'qrcode';
import { supabase } from '../supabase';

export default function AdminDashboard() {
  const router = useRouter();
  const [authorized, setAuthorized] = useState(false);

  // File Upload States
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  // Manual Entry States
  const [manualName, setManualName] = useState('');
  const [manualRegNo, setManualRegNo] = useState('');
  const [manualEmail, setManualEmail] = useState('');
  const [manualLoading, setManualLoading] = useState(false);
  const [manualStatus, setManualStatus] = useState('');

  // Retry Failed Emails States
  const [retryLoading, setRetryLoading] = useState(false);
  const [retryStatus, setRetryStatus] = useState('');
  const [retryFailedCount, setRetryFailedCount] = useState<number | null>(null);
  const stopAutoRef = useRef(false);

  // Email template card
  const [tplSubject, setTplSubject] = useState('');
  const [tplFrom, setTplFrom] = useState('');
  const [tplHtml, setTplHtml] = useState('');
  const [tplIsDefault, setTplIsDefault] = useState(true);
  const [tplUpdatedAt, setTplUpdatedAt] = useState<string | null>(null);
  const [tplBusy, setTplBusy] = useState(false);
  const [tplStatus, setTplStatus] = useState('');
  const [testEmail, setTestEmail] = useState('');
  const [previewQr, setPreviewQr] = useState('');

  useEffect(() => {
    async function checkUser() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        router.push('/login');
      } else {
        setAuthorized(true);
      }
    }
    checkUser();
  }, [router]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/');
  };

  // Sends the logged-in admin's token so the server can verify who is calling.
  async function callApi(path: string, body?: unknown, method: 'GET' | 'POST' = 'POST') {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      router.push('/login');
      throw new Error('Session expired. Please log in again.');
    }
    const res = await fetch(path, {
      method,
      headers: {
        ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
        Authorization: `Bearer ${session.access_token}`,
      },
      body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, json };
  }

  // ── Email template ────────────────────────────────────────────────────────
  type TemplateData = { subject: string; fromName: string; html: string; isDefault: boolean; updatedAt: string | null };

  function applyTemplate(t: TemplateData) {
    setTplSubject(t.subject);
    setTplFrom(t.fromName);
    setTplHtml(t.html);
    setTplIsDefault(t.isDefault);
    setTplUpdatedAt(t.updatedAt);
  }

  async function loadTemplateFromServer() {
    try {
      const { ok, json } = await callApi('/api/template', undefined, 'GET');
      if (ok && json.success) {
        applyTemplate(json.template);
        setTplStatus('');
      } else {
        setTplStatus(`Error: ${json.error || 'Could not load the email template.'}`);
      }
    } catch (err) {
      setTplStatus(`Error: ${err instanceof Error ? err.message : 'Could not load the email template.'}`);
    }
  }

  const handleTemplateFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setTplHtml(text);
      setTplStatus(`Loaded "${file.name}" into the editor. Check the preview, then press Save template.`);
    } catch {
      setTplStatus('Error: could not read that file.');
    } finally {
      input.value = '';
    }
  };

  const saveTemplate = async () => {
    setTplBusy(true);
    setTplStatus('Saving...');
    try {
      const { ok, json } = await callApi('/api/template', { subject: tplSubject, fromName: tplFrom, html: tplHtml });
      if (ok && json.success) {
        applyTemplate(json.template);
        setTplStatus('✅ Saved. All emails sent from now on use this design.');
      } else {
        setTplStatus(`Error: ${json.error || 'Could not save.'}`);
      }
    } catch (err) {
      setTplStatus(`Error: ${err instanceof Error ? err.message : 'Could not save.'}`);
    } finally {
      setTplBusy(false);
    }
  };

  const sendTestEmail = async () => {
    setTplBusy(true);
    setTplStatus('Sending test email...');
    try {
      const { ok, json } = await callApi('/api/template/test', {
        email: testEmail.trim(), subject: tplSubject, fromName: tplFrom, html: tplHtml,
      });
      setTplStatus(ok && json.success
        ? `✅ Test email sent to ${testEmail.trim()}. Check the inbox (and spam).`
        : `Error: ${json.error || 'Test email failed.'}`);
    } catch (err) {
      setTplStatus(`Error: ${err instanceof Error ? err.message : 'Test email failed.'}`);
    } finally {
      setTplBusy(false);
    }
  };

  const resetTemplate = async () => {
    if (!window.confirm('Go back to the built-in default email? Your saved design will be removed.')) return;
    setTplBusy(true);
    try {
      const { ok, json } = await callApi('/api/template', { reset: true });
      if (ok && json.success) {
        applyTemplate(json.template);
        setTplStatus('Reset to the built-in default.');
      } else {
        setTplStatus(`Error: ${json.error || 'Could not reset.'}`);
      }
    } catch (err) {
      setTplStatus(`Error: ${err instanceof Error ? err.message : 'Could not reset.'}`);
    } finally {
      setTplBusy(false);
    }
  };

  // Live preview: same placeholder rules as the server, with sample data
  const previewHtml = tplHtml
    .replace(/\{\{\s*QR\s*\}\}|cid:ticketqr/g, previewQr)
    .replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) =>
      (({ NAME: 'Sample Student', REG_NO: '25ABC1234', EMAIL: 'student@example.com' }) as Record<string, string>)[key] ?? ''
    );

  // ── Column detection for uploaded sheets ──────────────────────────────────
  const norm = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, '');

  // 1) exact header match first, 2) then a safer "contains" match
  const REG_EXACT = ['registrationnumber', 'registrationno', 'regno', 'regnumber', 'registration', 'reg', 'rollno', 'rollnumber', 'roll', 'enrollmentnumber', 'enrollmentno', 'enrollment', 'studentid', 'id'];
  const REG_CONTAINS = ['registration', 'regno', 'rollno', 'roll', 'enrol'];
  const EMAIL_EXACT = ['email', 'emailid', 'emailaddress', 'mail', 'mailid', 'email1'];
  const EMAIL_CONTAINS = ['email', 'mail'];
  const NAME_EXACT = ['name', 'fullname', 'studentname', 'participantname', 'candidatename'];
  const NAME_CONTAINS = ['name'];

  function pickColumn(headers: string[], exact: string[], contains: string[], avoid: string[] = []) {
    for (const want of exact) {
      const hit = headers.find((h) => norm(h) === want);
      if (hit) return hit;
    }
    for (const want of contains) {
      const hit = headers.find((h) => norm(h).includes(want) && !avoid.some((a) => norm(h).includes(a)));
      if (hit) return hit;
    }
    return null;
  }

  // ── Automatic sending loop ────────────────────────────────────────────────
  // Calls the server again and again until every email is sent. The server decides how
  // many may go out (100 per 15 minutes, one every ~2 seconds); this loop just keeps asking.
  const wait = async (ms: number, label: (secondsLeft: number) => void) => {
    const end = Date.now() + ms;
    while (!stopAutoRef.current && Date.now() < end) {
      label(Math.ceil((end - Date.now()) / 1000));
      await new Promise((r) => setTimeout(r, 1000));
    }
  };

  const fmt = (sec: number) => `${Math.floor(sec / 60)}m ${String(sec % 60).padStart(2, '0')}s`;

  const startAuto = async () => {
    if (retryLoading) return;
    stopAutoRef.current = false;
    setRetryLoading(true);
    setRetryFailedCount(null);
    let first = true;
    let totalSent = 0;
    let errorsInRow = 0;

    try {
      while (!stopAutoRef.current) {
        setRetryStatus(`Sending emails... (${totalSent} sent in this session)`);
        let json;
        try {
          ({ json } = await callApi('/api/email-worker', { resetAttempts: first }));
        } catch (err) {
          json = { error: err instanceof Error ? err.message : 'Network error' };
        }

        if (json.remaining === undefined) {
          errorsInRow++;
          if (errorsInRow >= 5) {
            setRetryStatus(`Error: ${json.error || 'Email worker failed.'}\nStopped after 5 failed attempts. Fix the problem and press Start again.`);
            return;
          }
          await wait(60_000, (s) => setRetryStatus(`Error: ${json.error || 'Email worker failed.'}\nTrying again in ${fmt(s)}...`));
          continue;
        }

        errorsInRow = 0;
        first = false;
        totalSent += json.sent || 0;
        setRetryFailedCount(json.remaining);

        const usageLine = Array.isArray(json.usage) && json.usage.length > 0
          ? `\n• This batch: ${(json.batchUsage || []).map((n: number, i: number) => `mailbox ${i + 1}: ${n}`).join(' | ')}\n• Last 24h: ${json.usage.map((n: number, i: number) => `mailbox ${i + 1}: ${n}/${json.dailyLimit}`).join(' | ')}`
          : '';

        const extra =
          usageLine +
          (json.noEmail ? `\n• ${json.noEmail} student(s) have an empty email column and cannot be mailed.` : '') +
          (json.gaveUp ? `\n• ${json.gaveUp} email(s) failed 20 times and were given up.` : '') +
          (json.errors?.length ? `\n• Last error: ${json.errors[0]}` : '');

        if (json.remaining === 0) {
          setRetryStatus(`✅ All done! ${totalSent} email(s) sent in this session. Nothing is pending.${extra}`);
          return;
        }
        if (json.gaveUp && json.gaveUp >= json.remaining) {
          setRetryStatus(`⚠️ ${json.remaining} email(s) could not be sent after many tries. Check the SMTP settings or the email addresses, then press Start again.${extra}`);
          return;
        }

        // Decide how long to wait before asking again
        const waitMs = (json.windowFull || json.dailyFull) && json.nextBatchInMinutes
          ? json.nextBatchInMinutes * 60_000 + 15_000
          : json.processed === 0
            ? 120_000   // everything left is waiting to be retried
            : 5_000;

        const reason = json.dailyFull
          ? 'Daily limit reached on all mailboxes. Checking again in'
          : json.windowFull
          ? 'Batch done - break. Next batch in'
          : json.processed === 0
            ? 'Failed emails retry in'
            : 'Continuing in';

        await wait(waitMs, (sec) =>
          setRetryStatus(
            `⏳ ${totalSent} sent this session, ${json.remaining} still pending.\n${reason} ${fmt(sec)}. Keep this tab open.${extra}`
          )
        );
      }
      setRetryStatus('Stopped. Nothing is lost: press Start to continue where it left off.');
    } finally {
      setRetryLoading(false);
    }
  };

  const stopAuto = () => {
    stopAutoRef.current = true;
  };

  // 1. Bulk upload (CSV / Excel). Parsing happens here; saving happens on the server.
  const CHUNK_SIZE = 300;

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;

    setLoading(true);
    setStatusMessage('Reading file (CSV/Excel)...');

    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet);

      if (rawRows.length === 0) {
        setStatusMessage('Could not read any rows: the uploaded file is empty.');
        return;
      }

      const headers = Object.keys(rawRows[0]);
      const regCol = pickColumn(headers, REG_EXACT, REG_CONTAINS);
      const emailCol = pickColumn(headers, EMAIL_EXACT, EMAIL_CONTAINS);
      const nameCol = pickColumn(headers, NAME_EXACT, NAME_CONTAINS, ['user', 'nick', 'father', 'mother', 'parent']);

      if (!regCol) {
        setStatusMessage(`Could not find a registration / roll number column. Headers found: ${headers.join(', ')}`);
        return;
      }

      const records = rawRows
        .map((row) => ({
          registration: String(row[regCol] ?? '').trim(),
          name: nameCol ? String(row[nameCol] ?? '').trim() : '',
          email: emailCol ? String(row[emailCol] ?? '').trim() : '',
        }))
        .filter((r) => r.registration !== '');

      const detected = `Columns used -> Registration: "${regCol}", Name: "${nameCol ?? 'none'}", Email: "${emailCol ?? 'none'}".`;

      let added = 0;
      let skipped = 0;
      let invalid = rawRows.length - records.length;
      let queued = 0;
      const problems: string[] = [];
      const totalChunks = Math.ceil(records.length / CHUNK_SIZE);

      for (let i = 0; i < totalChunks; i++) {
        setStatusMessage(`${detected}\nSaving chunk ${i + 1} of ${totalChunks}...`);
        const chunk = records.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
        const { ok, json } = await callApi('/api/register', { records: chunk });

        if (!ok || !json.success) {
          problems.push(`Chunk ${i + 1} failed: ${json.error || 'unknown error'}`);
          continue;
        }
        added += json.added;
        skipped += json.skipped;
        invalid += json.invalid;
        queued += json.emailQueued;
      }

      const lines = [
        problems.length === 0 ? 'Done!' : 'Finished with problems.',
        detected,
        `Added ${added} new record(s). ${queued} email(s) queued - they are sent automatically in batches of 100 every 15 minutes.`,
        `Skipped ${skipped} already-existing registration number(s). Ignored ${invalid} row(s) without a valid registration number.`,
        ...problems,
      ];
      setStatusMessage(lines.join('\n'));
      if (queued > 0) void startAuto();
    } catch (err) {
      console.error(err);
      setStatusMessage(`An error occurred: ${err instanceof Error ? err.message : 'Execution failed'}`);
    } finally {
      setLoading(false);
      input.value = ''; // allows re-uploading the same file
    }
  };

  // 2. Manual single registration
  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualRegNo.trim() || !manualName.trim()) {
      setManualStatus('Error: Name and Registration Number are required.');
      return;
    }

    setManualLoading(true);
    setManualStatus('Registering participant...');

    try {
      const regNo = manualRegNo.trim().toUpperCase();
      const { ok, json } = await callApi('/api/register', {
        records: [{ name: manualName.trim(), registration: regNo, email: manualEmail.trim() }],
        sendNow: true,
      });

      if (!ok || !json.success) {
        setManualStatus(`Error: ${json.error || 'Failed to add record.'}`);
        return;
      }
      if (json.added === 0) {
        setManualStatus(`Error: Registration number "${regNo}" already exists in the database.`);
        return;
      }

      if (json.emailQueued === 0) {
        setManualStatus(`Success! Registered "${manualName.trim()}" with no valid email (no pass mailed).`);
      } else if (json.send && json.send.sent > 0) {
        setManualStatus(`Success! Registered "${manualName.trim()}" and sent the pass by email.`);
      } else {
        setManualStatus(
          `Success! Registered "${manualName.trim()}". The email could not be sent right now` +
          `${json.send?.error ? ` (${json.send.error})` : ''}, so it is queued and will be retried automatically.`
        );
      }

      setManualName('');
      setManualRegNo('');
      setManualEmail('');
    } catch (err) {
      console.error(err);
      setManualStatus(`Error: ${err instanceof Error ? err.message : 'Failed to add manual record.'}`);
    } finally {
      setManualLoading(false);
    }
  };

  useEffect(() => {
    if (!authorized) return;
    const timer = setTimeout(() => { void loadTemplateFromServer(); }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authorized]);

  useEffect(() => {
    QRCode.toDataURL('SAMPLE-QR-CODE', { width: 240, margin: 1 }).then(setPreviewQr).catch(() => {});
  }, []);

  if (!authorized) {
    return (
      <main className="min-h-screen bg-gradient-to-br from-slate-50 to-gray-100 flex items-center justify-center font-sans">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-[#C99A2E] border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-semibold text-gray-500">Verifying session…</p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-50 to-gray-100 text-gray-900 font-sans">

      {/* Top Header Bar */}
      <header className="sticky top-0 z-10 bg-white/80 backdrop-blur-md border-b border-gray-200 shadow-sm">
        <div className="max-w-5xl mx-auto px-6 py-4 flex justify-between items-center">
          <div>
            <span className="text-[10px] font-black tracking-widest text-[#C99A2E] uppercase block">
              Restricted Access
            </span>
            <h1 className="text-lg font-black tracking-tight text-gray-900 leading-tight">
              QR-Email System — Admin Portal
            </h1>
          </div>
          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-600 px-4 py-2 rounded-xl text-xs font-bold transition-colors shadow-sm"
          >
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            Logout
          </button>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-6 py-8 space-y-6">

        {/* Info banner */}
        <div className="bg-amber-50 border border-amber-200 rounded-2xl px-5 py-3.5 flex items-center gap-3">
          <span className="text-xl">🔐</span>
          <p className="text-xs font-semibold text-amber-800">
            You are logged in as an administrator. Changes here directly affect the event database.
          </p>
        </div>

        {/* SECTION 0: Email template (changes per event) */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="h-1 bg-gradient-to-r from-[#D4AF37] to-[#C99A2E]" />
          <div className="p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <h2 className="text-base font-black text-gray-900 leading-tight">Email Template</h2>
                <p className="text-xs text-gray-500 mt-1 max-w-2xl">
                  The design of the email every student receives. Change it for each event: upload an .html file (or paste
                  the code), check the preview, send yourself a test, then save. Unsent emails use the saved design.
                </p>
              </div>
              <span className={`text-[11px] font-bold px-3 py-1 rounded-full border ${tplIsDefault ? 'bg-gray-50 text-gray-600 border-gray-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>
                {tplIsDefault ? 'Using built-in default' : `Custom template saved${tplUpdatedAt ? ' · ' + new Date(tplUpdatedAt).toLocaleString('en-IN') : ''}`}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-[11px] font-bold text-gray-600 uppercase tracking-wide">Email subject</span>
                <input
                  value={tplSubject}
                  onChange={(e) => setTplSubject(e.target.value)}
                  placeholder="Your ticket for Mister & Miss"
                  className="mt-1 w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/50"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-bold text-gray-600 uppercase tracking-wide">Sender name</span>
                <input
                  value={tplFrom}
                  onChange={(e) => setTplFrom(e.target.value)}
                  placeholder="Hostel Events Committee"
                  className="mt-1 w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/50"
                />
              </label>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              <label className="inline-flex items-center gap-2 bg-gray-900 hover:bg-black text-white px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors">
                📂 Upload HTML file
                <input type="file" accept=".html,.htm,text/html" onChange={handleTemplateFile} className="hidden" />
              </label>
              <span className="text-[11px] text-gray-500">
                Placeholders: <code className="bg-gray-100 px-1 rounded">{'{{NAME}}'}</code>{' '}
                <code className="bg-gray-100 px-1 rounded">{'{{REG_NO}}'}</code>{' '}
                <code className="bg-gray-100 px-1 rounded">{'{{EMAIL}}'}</code> and the QR image:{' '}
                <code className="bg-gray-100 px-1 rounded">{'<img src="{{QR}}">'}</code> (required). Also work in subject / sender.
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-[11px] font-bold text-gray-600 uppercase tracking-wide">HTML code (edit or paste here)</span>
                <textarea
                  value={tplHtml}
                  onChange={(e) => setTplHtml(e.target.value)}
                  spellCheck={false}
                  className="mt-1 w-full h-[460px] border border-gray-300 rounded-xl px-3 py-2 text-[11px] font-mono leading-snug focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/50"
                />
              </label>
              <div>
                <span className="text-[11px] font-bold text-gray-600 uppercase tracking-wide">Live preview (sample data)</span>
                <iframe
                  title="Email preview"
                  sandbox=""
                  srcDoc={previewHtml}
                  className="mt-1 w-full h-[460px] bg-white border border-gray-300 rounded-xl"
                />
              </div>
            </div>

            <div className="flex items-end gap-3 flex-wrap">
              <button
                onClick={saveTemplate}
                disabled={tplBusy || !tplHtml.trim()}
                className="bg-gradient-to-r from-[#D4AF37] to-[#C99A2E] text-white px-5 py-2.5 rounded-xl text-xs font-black shadow-sm disabled:opacity-50"
              >
                💾 Save template
              </button>
              <label className="block">
                <span className="text-[11px] font-bold text-gray-600 uppercase tracking-wide">Send a test to</span>
                <input
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1 block w-56 border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/50"
                />
              </label>
              <button
                onClick={sendTestEmail}
                disabled={tplBusy || !testEmail.trim() || !tplHtml.trim()}
                className="bg-white border border-gray-300 hover:bg-gray-50 text-gray-800 px-4 py-2.5 rounded-xl text-xs font-bold disabled:opacity-50"
              >
                ✉️ Send test email
              </button>
              {!tplIsDefault && (
                <button
                  onClick={resetTemplate}
                  disabled={tplBusy}
                  className="text-xs font-bold text-rose-600 hover:underline disabled:opacity-50 px-2 py-2.5"
                >
                  Reset to built-in default
                </button>
              )}
            </div>

            {tplStatus && (
              <div className={`text-xs font-semibold whitespace-pre-wrap rounded-xl px-4 py-3 border ${tplStatus.startsWith('Error') ? 'bg-rose-50 border-rose-200 text-rose-700' : tplStatus.startsWith('✅') ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-blue-50 border-blue-200 text-blue-700'}`}>
                {tplStatus}
              </div>
            )}
          </div>
        </div>

        {/* Two-column grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

          {/* SECTION 1: Bulk File Upload */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden flex flex-col">
            {/* Gold accent top */}
            <div className="h-1 bg-gradient-to-r from-[#C99A2E] to-amber-300" />

            <div className="p-6 flex flex-col flex-1">
              <div className="flex items-start gap-3 mb-4">
                <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-lg shrink-0">
                  📊
                </div>
                <div>
                  <span className="text-[10px] font-black text-[#C99A2E] uppercase tracking-widest block">Batch Automation</span>
                  <h2 className="text-base font-black text-gray-900 leading-tight">Bulk Sheet Upload</h2>
                </div>
              </div>

              <p className="text-xs text-gray-500 mb-5 leading-relaxed">
                Upload a Google Sheet export <span className="font-semibold text-gray-700">(.xlsx or .csv)</span>. Columns are auto-detected, registration numbers are saved in UPPERCASE, invalid emails are skipped, and duplicates are ignored automatically.
              </p>

              <div className="mt-auto flex flex-col gap-3">
                <label className={`relative flex flex-col items-center justify-center gap-2 border-2 border-dashed rounded-xl py-6 px-4 cursor-pointer transition-colors ${loading ? 'opacity-50 pointer-events-none border-gray-200' : 'border-gray-200 hover:border-[#C99A2E] hover:bg-amber-50/40'}`}>
                  <svg className="w-7 h-7 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
                  </svg>
                  <span className="text-xs font-bold text-gray-500">
                    {loading ? 'Processing…' : 'Click to upload .xlsx or .csv'}
                  </span>
                  <span className="text-[10px] text-gray-400">Supports bulk imports up to thousands of rows</span>
                  <input
                    type="file"
                    accept=".csv, .xlsx, .xls"
                    onChange={handleFileUpload}
                    disabled={loading}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                </label>

                {statusMessage && (
                  <div className={`p-3.5 rounded-xl text-xs font-medium whitespace-pre-line border ${statusMessage.startsWith('Done') || statusMessage.startsWith('Success')
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : statusMessage.startsWith('An error') || statusMessage.startsWith('Could not') || statusMessage.startsWith('Finished with problems')
                        ? 'bg-rose-50 border-rose-200 text-rose-700'
                        : 'bg-blue-50 border-blue-200 text-blue-700'
                    }`}>
                    {loading && (
                      <span className="inline-block w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin mr-2 align-middle" />
                    )}
                    {statusMessage}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* SECTION 2: Manual Single Record Addition */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden flex flex-col">
            {/* Dark accent top */}
            <div className="h-1 bg-gradient-to-r from-gray-700 to-gray-500" />

            <div className="p-6 flex flex-col flex-1">
              <div className="flex items-start gap-3 mb-4">
                <div className="w-9 h-9 rounded-xl bg-gray-100 border border-gray-200 flex items-center justify-center text-lg shrink-0">
                  ✏️
                </div>
                <div>
                  <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest block">Direct Insertion</span>
                  <h2 className="text-base font-black text-gray-900 leading-tight">Manual Registration</h2>
                </div>
              </div>

              <p className="text-xs text-gray-500 mb-5 leading-relaxed">
                Add an individual participant. Leave email blank or type <span className="font-semibold text-gray-700">&quot;null&quot;</span> to skip sending a pass.
              </p>

              <form onSubmit={handleManualSubmit} className="flex flex-col gap-3 mt-auto">
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Full Name"
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs border border-gray-200 rounded-xl bg-gray-50 text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-amber-300 focus:border-transparent transition"
                  />
                </div>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Registration No (e.g. 25BCE10001)"
                    value={manualRegNo}
                    onChange={(e) => setManualRegNo(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs border border-gray-200 rounded-xl bg-gray-50 text-gray-900 placeholder-gray-400 font-mono focus:outline-none focus:ring-2 focus:ring-amber-300 focus:border-transparent transition"
                  />
                </div>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Email Address (Optional)"
                    value={manualEmail}
                    onChange={(e) => setManualEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs border border-gray-200 rounded-xl bg-gray-50 text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-amber-300 focus:border-transparent transition"
                  />
                </div>
                <button
                  type="submit"
                  disabled={manualLoading}
                  className="w-full py-2.5 bg-gray-900 hover:bg-[#C99A2E] text-white font-black rounded-xl text-xs tracking-wide transition-all active:scale-[0.98] disabled:opacity-50 shadow-sm"
                >
                  {manualLoading ? (
                    <span className="inline-flex items-center justify-center gap-2">
                      <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Processing…
                    </span>
                  ) : 'Register & Send Pass'}
                </button>

                {manualStatus && (
                  <div className={`p-3.5 rounded-xl text-xs font-medium whitespace-pre-line border ${manualStatus.startsWith('Success')
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : manualStatus.startsWith('Error')
                        ? 'bg-rose-50 border-rose-200 text-rose-700'
                        : 'bg-blue-50 border-blue-200 text-blue-700'
                    }`}>
                    {manualStatus}
                  </div>
                )}
              </form>
            </div>
          </div>

        </div>

        {/* SECTION 3: Retry Failed Emails */}
        <div className="bg-white rounded-2xl border border-rose-200 shadow-sm overflow-hidden">
          {/* Red accent top */}
          <div className="h-1 bg-gradient-to-r from-rose-500 to-rose-400" />

          <div className="p-6">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-lg shrink-0">
                  🔁
                </div>
                <div>
                  <span className="text-[10px] font-black text-rose-500 uppercase tracking-widest block">Failure Recovery</span>
                  <h2 className="text-base font-black text-gray-900 leading-tight">Automatic Email Sending</h2>
                </div>
              </div>

              {retryFailedCount !== null && (
                <span className={`inline-flex items-center gap-1.5 text-xs font-black px-3 py-1.5 rounded-full border ${retryFailedCount === 0
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}>
                  {retryFailedCount === 0 ? '✓ All Clear' : `${retryFailedCount} Pending`}
                </span>
              )}
            </div>

            <p className="text-xs text-gray-500 mt-3 mb-5 leading-relaxed">
              Emails are also sent automatically in batches of 100 every 15 minutes. Use this button to send pending passes now (within the batch limit) and give
              emails that stopped retrying a fresh start. Safe to click multiple times — only unsent emails are sent.
            </p>

            <div className="flex flex-col gap-3">
              <button
                id="retry-failed-emails-btn"
                onClick={retryLoading ? stopAuto : startAuto}
                className="inline-flex items-center justify-center gap-2 bg-rose-600 hover:bg-rose-700 active:scale-[0.98] disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-xs font-black tracking-wide transition-all shadow-sm"
              >
                {retryLoading ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Running… click to stop
                  </>
                ) : (
                  <>
                    <span>▶</span> Start Automatic Sending
                  </>
                )}
              </button>

              {retryStatus && (
                <div className={`p-3.5 rounded-xl text-xs font-medium whitespace-pre-line border ${retryStatus.startsWith('✅')
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : retryStatus.startsWith('⚠️') || retryStatus.startsWith('Error')
                      ? 'bg-rose-50 border-rose-200 text-rose-700'
                      : 'bg-blue-50 border-blue-200 text-blue-700'
                  }`}>
                  {retryLoading && (
                    <span className="inline-block w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin mr-2 align-middle" />
                  )}
                  {retryStatus}
                </div>
              )}
            </div>
          </div>
        </div>

      </div>
    </main>
  );
}