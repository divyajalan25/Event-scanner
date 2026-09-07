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

  // 1. Bulk File Upload Handler (Excel / CSV)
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
          const matchedKey = keys.find((k) => k.toLowerCase().includes(keyword));
          if (matchedKey && row[matchedKey] !== undefined && row[matchedKey] !== null) {
            return String(row[matchedKey]).trim();
          }
        }
        return '';
      };

      const students = rawRows.map((row) => {
        const name = findColumnValue(row, ['name', 'full name', 'Full Name','student name']);
        const reg_no = findColumnValue(row, ['reg', 'roll', 'registration', 'id','Registration Number', 'enrollment']);
        const email = findColumnValue(row, ['email', 'mail', 'e-mail','Email Address']);
        return { name, reg_no, email };
      }).filter((s) => s.reg_no !== '');

      if (students.length === 0) {
        setStatusMessage('Could not find a valid registration/roll number column. Check your headers.');
        setLoading(false);
        return;
      }

      setStatusMessage(`Checking ${students.length} records against database...`);

      const regNumbers = students.map((s) => s.reg_no);
      const { data: existingRows, error: fetchError } = await supabase
        .from('attendees')
        .select('registration')
        .in('registration', regNumbers);

      if (fetchError) throw fetchError;

      const existingSet = new Set(existingRows?.map((row) => row.registration) || []);
      const newStudents = students.filter((s) => !existingSet.has(s.reg_no));
      const skippedCount = students.length - newStudents.length;

      if (newStudents.length === 0) {
        setStatusMessage(`Done! All ${students.length} participants already exist in the database. Skipped: ${skippedCount}`);
        setLoading(false);
        return;
      }

      setStatusMessage(`Preparing ${newStudents.length} new records (${skippedCount} skipped)...`);

      const recordsToInsert = newStudents.map((student) => {
        const hashString = `${student.reg_no}-${Math.random().toString(36).substring(2, 10)}`;
        const cleanedEmail = student.email ? student.email.trim() : '';
        const finalEmail = cleanedEmail !== '' && cleanedEmail.toLowerCase() !== 'null' ? cleanedEmail : null;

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

      const { error: dbError } = await supabase.from('attendees').insert(recordsToInsert);
      if (dbError) throw dbError;

      setStatusMessage(`Database saved! Dispatching emails for valid addresses...`);

      const recordsToEmail = recordsToInsert.filter((r) => r.email !== null);
      const BATCH_SIZE = 5;
      let newTicketsSent = 0;
      const timestamp = getReadableTimestamp();

      for (let i = 0; i < recordsToEmail.length; i += BATCH_SIZE) {
        const batch = recordsToEmail.slice(i, i + BATCH_SIZE);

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
                }),
              });

              const emailResult = await response.json();
              if (emailResult.success) {
                await supabase
                  .from('attendees')
                  .update({
                    email_sent: true,
                    email_timestamp: timestamp,
                  })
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

      setStatusMessage(
        `Done! Successfully added ${newStudents.length} records (${newTicketsSent} emails sent, ${newStudents.length - newTicketsSent} with null emails). Skipped ${skippedCount} existing.`
      );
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
      const finalEmail = cleanedEmail !== '' && cleanedEmail.toLowerCase() !== 'null' ? cleanedEmail : null;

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

        const res = await fetch('/api/send-ticket', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name,
            email: finalEmail,
            registrationNumber: regNo,
            qrCodeDataUrl,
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

  if (!authorized) {
    return (
      <main className="min-h-screen bg-[#F8F9FA] text-gray-900 flex items-center justify-center font-sans">
        <p className="text-gray-500 font-medium">Verifying admin session...</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F8F9FA] text-gray-900 p-8 font-sans">
      <div className="max-w-4xl mx-auto space-y-8">
        
        {/* Header */}
        <div className="flex justify-between items-center">
          <div>
            <span className="text-[10px] font-black tracking-widest text-[#C99A2E] uppercase block mb-1">
              Restricted Area
            </span>
            <h1 className="text-2xl font-black tracking-tight text-gray-900">
              Mister &amp; Miss — Admin Portal
            </h1>
          </div>
          <button
            onClick={handleLogout}
            className="bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-600 px-4 py-2 rounded-xl text-xs font-bold transition shadow-sm"
          >
            Logout
          </button>
        </div>

        {/* Grid Container for Upload & Manual Entry */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          {/* SECTION 1: Bulk File Upload */}
          <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-xl relative overflow-hidden flex flex-col justify-between">
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-[#C99A2E]" />
            <div>
              <span className="text-xs font-bold text-[#C99A2E] uppercase tracking-wider block mb-1">Batch Automation</span>
              <h2 className="text-lg font-black text-gray-900 mb-2">Bulk Sheet Upload</h2>
              <p className="text-xs text-gray-600 mb-6 font-medium">
                Upload your Google Sheet export (.xlsx or .csv). Columns are auto-detected, empty emails are handled as null, and new rows are processed instantly.
              </p>
            </div>

            <div className="flex flex-col gap-4">
              <input
                type="file"
                accept=".csv, .xlsx, .xls"
                onChange={handleFileUpload}
                disabled={loading}
                className="block w-full text-xs text-gray-500 file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-gray-900 file:text-white hover:file:bg-[#C99A2E] cursor-pointer disabled:opacity-50 transition-all"
              />

              {statusMessage && (
                <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium text-gray-700 whitespace-pre-line">
                  {statusMessage}
                </div>
              )}
            </div>
          </div>

          {/* SECTION 2: Manual Single Record Addition */}
          <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-xl relative overflow-hidden flex flex-col justify-between">
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-gray-900" />
            <div>
              <span className="text-xs font-bold text-gray-900 uppercase tracking-wider block mb-1">Direct Insertion</span>
              <h2 className="text-lg font-black text-gray-900 mb-2">Manual Registration</h2>
              <p className="text-xs text-gray-600 mb-4 font-medium">
                Add an individual participant directly. Leave email blank or type "null" if no email is required.
              </p>
            </div>

            <form onSubmit={handleManualSubmit} className="space-y-3">
              <input
                type="text"
                placeholder="Full Name"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-gray-200 rounded-lg focus:outline-none focus:border-[#C99A2E]"
              />
              <input
                type="text"
                placeholder="Registration No (e.g., 25BCE10001)"
                value={manualRegNo}
                onChange={(e) => setManualRegNo(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-gray-200 rounded-lg focus:outline-none focus:border-[#C99A2E]"
              />
              <input
                type="text"
                placeholder="Email Address (Optional / Null)"
                value={manualEmail}
                onChange={(e) => setManualEmail(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-gray-200 rounded-lg focus:outline-none focus:border-[#C99A2E]"
              />
              <button
                type="submit"
                disabled={manualLoading}
                className="w-full py-2.5 bg-gray-900 text-white font-bold rounded-lg text-xs hover:bg-[#C99A2E] hover:text-black transition-colors disabled:opacity-50"
              >
                {manualLoading ? 'Processing...' : 'Register & Send Pass'}
              </button>

              {manualStatus && (
                <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium text-gray-700 whitespace-pre-line">
                  {manualStatus}
                </div>
              )}
            </form>
          </div>

        </div>

      </div>
    </main>
  );
}
