'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Papa from 'papaparse';
import { supabase } from '../supabase';
import QRCode from 'qrcode';

interface StudentData {
  name: string;
  reg_no: string;
  email: string;
}

export default function AdminDashboard() {
  const router = useRouter();
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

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

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setStatusMessage('Parsing CSV file...');

    Papa.parse<StudentData>(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        const students = results.data.filter((s) => s.reg_no && s.email);
        if (students.length === 0) {
          setStatusMessage('No valid student records found in CSV.');
          setLoading(false);
          return;
        }

        setStatusMessage(`Checking ${students.length} records against database...`);

        try {
          // 1. Fetch all existing registration numbers in one single query
          const regNumbers = students.map((s) => s.reg_no);
          const { data: existingRows, error: fetchError } = await supabase
            .from('attendees')
            .select('registration')
            .in('registration', regNumbers);

          if (fetchError) throw fetchError;

          const existingSet = new Set(existingRows?.map((row) => row.registration) || []);
          
          // 2. Filter out already existing students
          const newStudents = students.filter((s) => !existingSet.has(s.reg_no));
          const skippedCount = students.length - newStudents.length;

          if (newStudents.length === 0) {
            setStatusMessage(`Done! All ${students.length} participants already exist in the database. Skipped: ${skippedCount}`);
            setLoading(false);
            return;
          }

          setStatusMessage(`Preparing ${newStudents.length} new records (${skippedCount} skipped)...`);

          // 3. Build payload for bulk insert
          const recordsToInsert = newStudents.map((student) => {
            const hashString = `${student.reg_no}-${Math.random().toString(36).substring(2, 10)}`;
            return {
              registration: student.reg_no,
              name: student.name,
              email: student.email,
              hash_string: hashString,
              is_scanned: false,
              scan_timestamp: null,
              email_sent: false,
              email_timestamp: null,
            };
          });

          // 4. Bulk insert all new records into Supabase in one command
          const { error: dbError } = await supabase.from('attendees').insert(recordsToInsert);
          if (dbError) throw dbError;

          setStatusMessage(`Database saved! Dispatching emails in parallel...`);

          // 5. Send emails in parallel batches of 5 for speed without hitting rate limits
          const BATCH_SIZE = 5;
          let newTicketsSent = 0;
          const timestamp = getReadableTimestamp();

          for (let i = 0; i < recordsToInsert.length; i += BATCH_SIZE) {
            const batch = recordsToInsert.slice(i, i + BATCH_SIZE);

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
                  } else {
                    console.error(`Failed to send email to ${record.email}:`, emailResult.error);
                  }
                } catch (emailErr) {
                  console.error(`Email dispatch error for ${record.email}:`, emailErr);
                }
              })
            );

            setStatusMessage(
              `Progress: Emailed ${newTicketsSent} / ${newStudents.length} new passes...`
            );
          }

          setStatusMessage(
            `Done! Successfully added & mailed ${newTicketsSent} new pass(es). Skipped ${skippedCount} existing participant(s).`
          );
        } catch (err: any) {
          console.error(err);
          setStatusMessage(`An error occurred: ${err.message || 'Execution failed'}`);
        } finally {
          setLoading(false);
        }
      },
    });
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
      <div className="max-w-2xl mx-auto">
        <div className="flex justify-between items-center mb-8">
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

        <div className="bg-white rounded-2xl p-8 border border-gray-200 shadow-xl relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-[#C99A2E]" />
          <p className="text-sm text-gray-600 mb-6 font-medium">
            Upload your participant CSV file. Existing registration numbers are automatically skipped, and new ones will receive their official digital passes via email instantly.
          </p>

          <div className="flex flex-col gap-4">
            <input
              type="file"
              accept=".csv"
              onChange={handleFileUpload}
              disabled={loading}
              className="block w-full text-sm text-gray-500 file:mr-4 file:py-3 file:px-5 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-gray-900 file:text-white hover:file:bg-[#C99A2E] cursor-pointer disabled:opacity-50 transition-all"
            />

            {statusMessage && (
              <div className="p-4 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium text-gray-700 whitespace-pre-line">
                {statusMessage}
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
