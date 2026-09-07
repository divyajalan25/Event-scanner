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
        const students = results.data;
        setStatusMessage(`Analyzing ${students.length} students for new entries...`);

        try {
          let newTicketsSent = 0;
          let skippedCount = 0;

          for (let i = 0; i < students.length; i++) {
            const student = students[i];
            if (!student.reg_no || !student.email) continue;

            const { data: existingStudent } = await supabase
              .from('attendees')
              .select('registration')
              .eq('registration', student.reg_no)
              .single();

            if (existingStudent) {
              skippedCount++;
              continue;
            }

            const hashString = `${student.reg_no}-${Math.random().toString(36).substring(2, 10)}`;
            const qrCodeDataUrl = await QRCode.toDataURL(hashString);

            const { error: dbError } = await supabase.from('attendees').insert({
              registration: student.reg_no,
              name: student.name,
              email: student.email,
              hash_string: hashString,
              is_scanned: false,
              scan_timestamp: null,
              email_sent: false,
              email_timestamp: null,
            });

            if (dbError) {
              console.error(`Database error for ${student.email}:`, dbError);
              continue;
            }

            const response = await fetch('/api/send-ticket', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                name: student.name,
                email: student.email,
                registrationNumber: student.reg_no,
                qrCodeDataUrl,
              }),
            });

            const emailResult = await response.json();
            const timestamp = getReadableTimestamp();

            if (!emailResult.success) {
              console.error(`Failed to send email to ${student.email}:`, emailResult.error);
            } else {
              await supabase
                .from('attendees')
                .update({
                  email_sent: true,
                  email_timestamp: timestamp,
                })
                .eq('registration', student.reg_no);

              newTicketsSent++;
            }

            setStatusMessage(
              `Progress: Checked ${i + 1} / ${students.length} | Sent: ${newTicketsSent} | Skipped: ${skippedCount}`
            );
          }

          setStatusMessage(
            `Done! Successfully sent ${newTicketsSent} new pass(es). Skipped ${skippedCount} existing participant(s).`
          );
        } catch (err) {
          console.error(err);
          setStatusMessage('An error occurred during execution.');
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
