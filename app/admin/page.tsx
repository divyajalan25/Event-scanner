'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import * as XLSX from 'xlsx';
import { supabase } from '../supabase';
import QRCode from 'qrcode';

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

  const getReadableTimestamp = () => {
    return new Date().toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  };

  // Email format validator
  const isValidEmail = (email: string): boolean => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  };

  // 1. Bulk File Upload Handler (Excel / CSV)
  const CHUNK_SIZE = 500;

  function chunkArray<T>(arr: T[], size: number): T[][] {
    const out: T[][] = [];
    for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
    return out;
  }

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setStatusMessage('Reading file (CSV/Excel)...');

    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const rawRows = XLSX.utils.sheet_to_json<any>(worksheet);

      if (rawRows.length === 0) {
        setStatusMessage('The uploaded file is empty.');
        setLoading(false);
        return;
      }

      setStatusMessage(`Analyzing ${rawRows.length} records and auto-detecting columns...`);

      const findColumnValue = (row: any, keywords: string[]): string => {
        const keys = Object.keys(row);
        for (const keyword of keywords) {
          const matchedKey = keys.find((k) => k.toLowerCase().includes(keyword.toLowerCase()));
          if (matchedKey && row[matchedKey] !== undefined && row[matchedKey] !== null) {
            return String(row[matchedKey]).trim();
          }
        }
        return '';
      };

      const students = rawRows
        .map((row) => {
          const name = findColumnValue(row, ['name', 'full name', 'student name']);
          const reg_no = findColumnValue(row, ['reg', 'roll', 'registration', 'id', 'enrollment']);
          const email = findColumnValue(row, ['email', 'mail', 'e-mail']);
          return { name, reg_no, email };
        })
        .filter((s) => s.reg_no !== '');

      if (students.length === 0) {
        setStatusMessage('Could not find a valid registration/roll number column. Check your headers.');
        setLoading(false);
        return;
      }

      const recordsToInsert = students.map((student) => {
        const hashString = `${student.reg_no}-${Math.random().toString(36).substring(2, 10)}`;
        const cleanedEmail = student.email ? student.email.trim() : '';
        const finalEmail = cleanedEmail !== '' && cleanedEmail.toLowerCase() !== 'null' && isValidEmail(cleanedEmail) ? cleanedEmail : null;

        return {
          registration: student.reg_no,
          name: student.name || 'Attendee',
          email: finalEmail,
          hash_string: hashString,
          is_scanned: false,
          scan_timestamp: null,
          email_sent: false,
          email_timestamp: null,
        };
      });

      const insertedRecords: typeof recordsToInsert = [];
      const chunks = chunkArray(recordsToInsert, CHUNK_SIZE);

      for (let i = 0; i < chunks.length; i++) {
        setStatusMessage(`Saving records ${i * CHUNK_SIZE + 1}-${Math.min((i + 1) * CHUNK_SIZE, recordsToInsert.length)} of ${recordsToInsert.length}...`);

        const { data: chunkData, error: chunkError } = await supabase
          .from('attendees')
          .upsert(chunks[i], { onConflict: 'registration', ignoreDuplicates: true })
          .select('registration, name, email, hash_string');

        if (chunkError) {
          console.error(`Chunk ${i + 1} failed:`, chunkError);
          continue;
        }

        if (chunkData) insertedRecords.push(...(chunkData as typeof recordsToInsert));
      }

      const skippedCount = recordsToInsert.length - insertedRecords.length;

      if (insertedRecords.length === 0) {
        setStatusMessage(`Done! No new records added (${skippedCount} already existed or failed).`);
        setLoading(false);
        return;
      }

      setStatusMessage(`Database saved! Dispatching emails for valid addresses...`);

      const recordsToEmail = insertedRecords.filter((r) => r.email !== null);
      const EMAIL_BATCH_SIZE = 5;
      let newTicketsSent = 0;
      const timestamp = getReadableTimestamp();

      // ── Calculate SMTP account index ONCE before the loop ────────────────
      // This avoids hitting the DB on every single email API call.
      const { count: alreadySentCount } = await supabase
        .from('attendees')
        .select('*', { count: 'exact', head: true })
        .eq('email_sent', true);
      const LIMIT_PER_ACCOUNT = 1900;
      const accountIndex = Math.floor((alreadySentCount ?? 0) / LIMIT_PER_ACCOUNT);
      // ───────────────────────────────────────────────────────────────────

      for (let i = 0; i < recordsToEmail.length; i += EMAIL_BATCH_SIZE) {
        const batch = recordsToEmail.slice(i, i + EMAIL_BATCH_SIZE);

        await Promise.all(
          batch.map(async (record) => {
            try {
              const qrCodeDataUrl = await QRCode.toDataURL(record.hash_string);

              const response = await fetch('/api/send-ticket', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  name: record.name,
                  email: record.email,
                  registrationNumber: record.registration,
                  qrCodeDataUrl,
                  accountIndex,          // ← passed from pre-calculated value
                }),
              });

              const emailResult = await response.json();
              if (emailResult.success) {
                await supabase
                  .from('attendees')
                  .update({ email_sent: true, email_timestamp: timestamp })
                  .eq('registration', record.registration);

                newTicketsSent++;
              }
            } catch (emailErr) {
              console.error(`Email dispatch error:`, emailErr);
            }
          })
        );

        setStatusMessage(`Progress: Emailed ${newTicketsSent} / ${recordsToEmail.length} passes...`);
      }

      setStatusMessage(`Done! Added ${insertedRecords.length} new records (${newTicketsSent} emails sent, ${insertedRecords.length - newTicketsSent} with null/failed emails). Skipped ${skippedCount} existing/duplicate.`);
    } catch (err: any) {
      console.error(err);
      setStatusMessage(`An error occurred: ${err.message || 'Execution failed'}`);
    } finally {
      setLoading(false);
    }
  };

  // 2. Manual Single Record Addition Handler
  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualRegNo.trim() || !manualName.trim()) {
      setManualStatus('Error: Name and Registration Number are required.');
      return;
    }

    setManualLoading(true);
    setManualStatus('Checking & registering participant...');

    try {
      const regNo = manualRegNo.trim();
      const name = manualName.trim();
      const cleanedEmail = manualEmail ? manualEmail.trim() : '';
      const finalEmail = cleanedEmail !== '' && cleanedEmail.toLowerCase() !== 'null' && isValidEmail(cleanedEmail) ? cleanedEmail : null;

      // Check if already exists
      const { data: existing } = await supabase
        .from('attendees')
        .select('registration')
        .eq('registration', regNo)
        .single();

      if (existing) {
        setManualStatus(`Error: Registration number "${regNo}" already exists in the database.`);
        setManualLoading(false);
        return;
      }

      const hashString = `${regNo}-${Math.random().toString(36).substring(2, 10)}`;
      const timestamp = getReadableTimestamp();

      // Insert record
      const { error: insertError } = await supabase.from('attendees').insert({
        registration: regNo,
        name: name,
        email: finalEmail,
        hash_string: hashString,
        is_scanned: false,
        scan_timestamp: null,
        email_sent: false,
        email_timestamp: null,
      });

      if (insertError) throw insertError;

      // Send email if provided
      if (finalEmail) {
        setManualStatus('Participant saved! Generating QR & sending pass...');
        const qrCodeDataUrl = await QRCode.toDataURL(hashString);

        // Calculate accountIndex once for this single send
        const { count: alreadySentCount } = await supabase
          .from('attendees')
          .select('*', { count: 'exact', head: true })
          .eq('email_sent', true);
        const LIMIT_PER_ACCOUNT = 1900;
        const accountIndex = Math.floor((alreadySentCount ?? 0) / LIMIT_PER_ACCOUNT);

        const res = await fetch('/api/send-ticket', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name,
            email: finalEmail,
            registrationNumber: regNo,
            qrCodeDataUrl,
            accountIndex,          // ← passed from pre-calculated value
          }),
        });

        const emailResult = await res.json();
        if (emailResult.success) {
          await supabase
            .from('attendees')
            .update({ email_sent: true, email_timestamp: timestamp })
            .eq('registration', regNo);
          setManualStatus(`Success! Registered "${name}" and sent pass via email.`);
        } else {
          setManualStatus(`Saved to DB, but email failed to send: ${emailResult.error}`);
        }
      } else {
        setManualStatus(`Success! Registered "${name}" with null email (no pass mailed).`);
      }

      // Reset form fields
      setManualName('');
      setManualRegNo('');
      setManualEmail('');
    } catch (err: any) {
      console.error(err);
      setManualStatus(`Error: ${err.message || 'Failed to add manual record.'}`);
    } finally {
      setManualLoading(false);
    }
  };

  // 3. Retry Failed Emails Handler
  const handleRetryFailed = async () => {
    setRetryLoading(true);
    setRetryStatus('Fetching attendees with failed/pending emails...');
    setRetryFailedCount(null);

    try {
      // Fetch all attendees where email was NOT sent but an email address exists
      const { data: failedRecords, error: fetchError } = await supabase
        .from('attendees')
        .select('registration, name, email, hash_string')
        .eq('email_sent', false)
        .not('email', 'is', null);

      if (fetchError) throw fetchError;
      if (!failedRecords || failedRecords.length === 0) {
        setRetryStatus('✅ No pending emails found. All records with email addresses have been sent successfully.');
        setRetryFailedCount(0);
        setRetryLoading(false);
        return;
      }

      setRetryFailedCount(failedRecords.length);
      setRetryStatus(`Found ${failedRecords.length} pending record(s). Calculating SMTP account...`);

      // Calculate accountIndex once before the loop
      const { count: alreadySentCount } = await supabase
        .from('attendees')
        .select('*', { count: 'exact', head: true })
        .eq('email_sent', true);
      const LIMIT_PER_ACCOUNT = 1900;
      const accountIndex = Math.floor((alreadySentCount ?? 0) / LIMIT_PER_ACCOUNT);

      const EMAIL_BATCH_SIZE = 5;
      const timestamp = getReadableTimestamp();
      let retried = 0;
      let succeeded = 0;
      const failed: string[] = [];

      for (let i = 0; i < failedRecords.length; i += EMAIL_BATCH_SIZE) {
        const batch = failedRecords.slice(i, i + EMAIL_BATCH_SIZE);

        await Promise.all(
          batch.map(async (record) => {
            try {
              const qrCodeDataUrl = await QRCode.toDataURL(record.hash_string);

              const response = await fetch('/api/send-ticket', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  name: record.name,
                  email: record.email,
                  registrationNumber: record.registration,
                  qrCodeDataUrl,
                  accountIndex,
                }),
              });

              const result = await response.json();
              if (result.success) {
                await supabase
                  .from('attendees')
                  .update({ email_sent: true, email_timestamp: timestamp })
                  .eq('registration', record.registration);
                succeeded++;
              } else {
                failed.push(`${record.name} (${record.registration}): ${result.error}`);
              }
            } catch (err: any) {
              failed.push(`${record.name} (${record.registration}): ${err.message || 'Network error'}`);
            }
            retried++;
          })
        );

        setRetryStatus(`Retrying... ${retried} / ${failedRecords.length} processed (${succeeded} succeeded)`);
      }

      if (failed.length === 0) {
        setRetryStatus(`✅ Done! All ${succeeded} pending email(s) sent successfully.`);
      } else {
        setRetryStatus(
          `⚠️ Completed with issues:\n` +
          `• Succeeded: ${succeeded}\n` +
          `• Still failed: ${failed.length}\n\n` +
          `Failed recipients:\n${failed.map((f) => `  - ${f}`).join('\n')}`
        );
      }
    } catch (err: any) {
      console.error(err);
      setRetryStatus(`Error: ${err.message || 'Failed to retry emails.'}`);
    } finally {
      setRetryLoading(false);
    }
  };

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
              Mister &amp; Miss — Admin Portal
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
                Upload a Google Sheet export <span className="font-semibold text-gray-700">(.xlsx or .csv)</span>. Columns are auto-detected, invalid emails are skipped, and duplicates are ignored automatically.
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
                  <div className={`p-3.5 rounded-xl text-xs font-medium whitespace-pre-line border ${
                    statusMessage.startsWith('Done') || statusMessage.startsWith('Success')
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : statusMessage.startsWith('An error') || statusMessage.startsWith('Could not')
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
                Add an individual participant. Leave email blank or type <span className="font-semibold text-gray-700">"null"</span> to skip sending a pass.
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
                  <div className={`p-3.5 rounded-xl text-xs font-medium whitespace-pre-line border ${
                    manualStatus.startsWith('Success')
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
                  <h2 className="text-base font-black text-gray-900 leading-tight">Retry Failed Emails</h2>
                </div>
              </div>

              {retryFailedCount !== null && (
                <span className={`inline-flex items-center gap-1.5 text-xs font-black px-3 py-1.5 rounded-full border ${
                  retryFailedCount === 0
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}>
                  {retryFailedCount === 0 ? '✓ All Clear' : `${retryFailedCount} Pending`}
                </span>
              )}
            </div>

            <p className="text-xs text-gray-500 mt-3 mb-5 leading-relaxed">
              Scans the database for attendees where email delivery failed or was skipped, and retries sending their entry pass.
              Safe to run multiple times — only unsent emails are retried.
            </p>

            <div className="flex flex-col gap-3">
              <button
                id="retry-failed-emails-btn"
                onClick={handleRetryFailed}
                disabled={retryLoading}
                className="inline-flex items-center justify-center gap-2 bg-rose-600 hover:bg-rose-700 active:scale-[0.98] disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-xs font-black tracking-wide transition-all shadow-sm"
              >
                {retryLoading ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Retrying…
                  </>
                ) : (
                  <>
                    <span>🔁</span> Retry All Failed Emails
                  </>
                )}
              </button>

              {retryStatus && (
                <div className={`p-3.5 rounded-xl text-xs font-medium whitespace-pre-line border ${
                  retryStatus.startsWith('✅')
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
