'use client';

import { useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import QRCode from 'qrcode';
import Papa from 'papaparse';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

const getSupabase = () => {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || '',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
  );
};

interface Participant {
  id: string;
  name: string;
  registration_number: string;
  email: string;
  checked_in: boolean;
}

export default function AdminDashboard() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [regNo, setRegNo] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const [searchTerm, setSearchTerm] = useState('');
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);

  // Single Registration Handler
  const handleSingleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !regNo) {
      setStatusMsg('Please fill in Name and Registration Number.');
      return;
    }

    setLoading(true);
    setStatusMsg('Generating pass & saving to database...');

    try {
      const supabase = getSupabase();
      const { error: dbError } = await supabase.from('participants').insert([
        {
          name,
          registration_number: regNo,
          email: email.trim() !== '' ? email : null,
          checked_in: false,
        },
      ]);

      if (dbError) throw new Error(dbError.message);

      if (email && email.trim() !== '') {
        const qrData = `REG:${regNo}|NAME:${name}`;
        const qrCodeDataUrl = await QRCode.toDataURL(qrData, { width: 300, margin: 2 });

        const res = await fetch('/api/send-ticket', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, email, registrationNumber: regNo, qrCodeDataUrl }),
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.error);
      }

      setStatusMsg('Registration successful! Record saved & pass sent.');
      setName('');
      setEmail('');
      setRegNo('');
    } catch (err: any) {
      setStatusMsg(`Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Lightning-Fast Bulk CSV Upload Handler
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setStatusMsg('Parsing CSV and processing records...');

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        try {
          const csvRows = results.data as any[];
          const recordsToInsert = [];
          const recordsToEmail = [];

          for (const row of csvRows) {
            const rowName = row.name || row.Name;
            const rowRegNo = row.registrationNumber || row['Reg No'] || row.reg_no || row.RegistrationNumber;
            const rowEmail = (row.email || row.Email || '').trim();

            if (!rowName || !rowRegNo) continue;

            recordsToInsert.push({
              name: rowName,
              registration_number: rowRegNo,
              email: rowEmail !== '' ? rowEmail : null,
              checked_in: false,
            });

            if (rowEmail !== '') {
              recordsToEmail.push({ name: rowName, regNo: rowRegNo, email: rowEmail });
            }
          }

          if (recordsToInsert.length === 0) {
            throw new Error('No valid records found in CSV. Check column headers (name, registrationNumber, email).');
          }

          const supabase = getSupabase();

          setStatusMsg(`Saving ${recordsToInsert.length} records to database...`);
          const { error: dbError } = await supabase.from('participants').insert(recordsToInsert);
          if (dbError) throw new Error(dbError.message);

          setStatusMsg(`Database saved! Sending emails in background (Batch mode)...`);
          const BATCH_SIZE = 5;

          for (let i = 0; i < recordsToEmail.length; i += BATCH_SIZE) {
            const batch = recordsToEmail.slice(i, i + BATCH_SIZE);
            await Promise.all(
              batch.map(async (record) => {
                try {
                  const qrData = `REG:${record.regNo}|NAME:${record.name}`;
                  const qrCodeDataUrl = await QRCode.toDataURL(qrData, { width: 300, margin: 2 });

                  await fetch('/api/send-ticket', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      name: record.name,
                      email: record.email,
                      registrationNumber: record.regNo,
                      qrCodeDataUrl,
                    }),
                  });
                } catch (emailErr) {
                  console.error(`Failed to email ${record.email}:`, emailErr);
                }
              })
            );
          }

          setStatusMsg(`Successfully processed ${recordsToInsert.length} records into database!`);
        } catch (err: any) {
          setStatusMsg(`CSV Error: ${err.message}`);
        } finally {
          setLoading(false);
        }
      },
      error: (error) => {
        setStatusMsg(`Failed to parse CSV: ${error.message}`);
        setLoading(false);
      },
    });
  };

  // Search Database for Gate Scanner
  const handleSearch = async (query: string) => {
    setSearchTerm(query);
    if (!query.trim()) {
      setParticipants([]);
      return;
    }

    setSearchLoading(true);
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('participants')
      .select('*')
      .or(`name.ilike.%${query}%,registration_number.ilike.%${query}%`)
      .limit(10);

    if (error) console.error(error);
    else setParticipants(data || []);
    setSearchLoading(false);
  };

  // Check-in Toggle
  const handleCheckIn = async (id: string, currentStatus: boolean) => {
    const newStatus = !currentStatus;
    const supabase = getSupabase();
    const { error } = await supabase
      .from('participants')
      .update({ checked_in: newStatus })
      .eq('id', id);

    if (error) {
      setStatusMsg(`Failed to update check-in: ${error.message}`);
    } else {
      setStatusMsg('Check-in status updated!');
      setParticipants(participants.map((p) => (p.id === id ? { ...p, checked_in: newStatus } : p)));
      setTimeout(() => setStatusMsg(''), 3000);
    }
  };

  return (
    <main className="min-h-screen bg-[#F8F9FA] text-[#111827] font-sans pb-16">
      <header className="w-full border-b border-gray-200 bg-white/80 backdrop-blur-md sticky top-0 z-50 px-8 py-4 flex items-center justify-between shadow-sm">
        <Link href="/" className="text-xs font-black tracking-widest text-[#C99A2E] uppercase hover:underline">
          &larr; Back to Home Hub
        </Link>
        <span className="text-xs font-bold uppercase text-gray-500 tracking-wider">
          Admin &amp; Gate Scanner Portal
        </span>
      </header>

      <div className="max-w-4xl mx-auto px-6 py-10 space-y-10">
        <div className="text-center">
          <div className="inline-block mb-3 px-3 py-1 rounded-full bg-[#D4AF37]/10 text-[#C99A2E] text-xs font-black tracking-widest uppercase border border-[#D4AF37]/20">
            Control Center
          </div>
          <h1 className="text-3xl md:text-5xl font-black tracking-tight text-gray-900">
            ADMIN &amp; <span className="text-[#C99A2E]">SCANNER</span>
          </h1>
        </div>

        {statusMsg && (
          <div className="p-4 bg-[#1A180E] border border-[#C99A2E] rounded-xl text-[#D4AF37] text-xs font-medium text-center shadow-sm">
            {statusMsg}
          </div>
        )}

        {/* SECTION 1: REGISTRATION TOOLS */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-md flex flex-col justify-between">
            <div>
              <span className="text-xs font-bold text-[#C99A2E] uppercase tracking-wider block mb-1">Batch Automation</span>
              <h2 className="text-xl font-black text-gray-900 mb-2">Bulk CSV Upload</h2>
              <p className="text-xs text-gray-500 mb-4">Upload spreadsheet to insert records instantly and trigger parallel email dispatch.</p>
            </div>
            <div>
              <input
                type="file"
                accept=".csv"
                onChange={handleFileUpload}
                disabled={loading}
                className="w-full text-xs text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-[#D4AF37]/10 file:text-[#C99A2E] hover:file:bg-[#D4AF37]/20 cursor-pointer border border-gray-200 rounded-xl p-2 bg-gray-50"
              />
              <p className="text-[10px] text-gray-400 mt-2">Required headers: <code>name</code>, <code>registrationNumber</code>, <code>email</code></p>
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-md flex flex-col justify-between">
            <div>
              <span className="text-xs font-black text-gray-900 uppercase tracking-wider block mb-1">Manual Entry</span>
              <h2 className="text-xl font-black text-gray-900 mb-2">Single Registration</h2>
            </div>
            <form onSubmit={handleSingleSubmit} className="space-y-3 mt-2">
              <input
                type="text"
                placeholder="Full Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-gray-200 rounded-lg focus:outline-none focus:border-[#C99A2E]"
              />
              <input
                type="text"
                placeholder="Registration No (e.g. 25BCE10001)"
                value={regNo}
                onChange={(e) => setRegNo(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-gray-200 rounded-lg focus:outline-none focus:border-[#C99A2E]"
              />
              <input
                type="email"
                placeholder="Email ID (Optional)"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-gray-200 rounded-lg focus:outline-none focus:border-[#C99A2E]"
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 bg-gray-900 text-white font-bold rounded-lg text-xs hover:bg-[#C99A2E] hover:text-black transition-colors"
              >
                {loading ? 'Processing...' : 'Register & Send Pass'}
              </button>
            </form>
          </div>
        </div>

        {/* SECTION 2: LIVE GATE SCANNER */}
        <div className="bg-white p-8 rounded-2xl border border-gray-200 shadow-md">
          <div className="mb-6">
            <span className="text-xs font-bold text-blue-600 uppercase tracking-wider block mb-1">Gate Operations</span>
            <h2 className="text-2xl font-black text-gray-900 mb-2">Live Gate Scanner</h2>
            <p className="text-xs text-gray-500">Search by student name or registration number to verify and check-in guests at the entrance.</p>
          </div>

          <input
            type="text"
            placeholder="Search by Name or Registration No..."
            value={searchTerm}
            onChange={(e) => handleSearch(e.target.value)}
            className="w-full px-4 py-3 text-sm bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:border-[#C99A2E] mb-6"
          />

          {searchLoading && <p className="text-xs text-gray-400 text-center mb-4">Searching database...</p>}

          <div className="space-y-3">
            {participants.map((p) => (
              <div key={p.id} className="p-4 bg-gray-50 border border-gray-200 rounded-xl flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-gray-900">{p.name}</p>
                  <p className="text-xs font-bold text-[#C99A2E]">{p.registration_number}</p>
                  <p className="text-[11px] text-gray-500">{p.email || 'No email provided'}</p>
                </div>
                <button
                  onClick={() => handleCheckIn(p.id, p.checked_in)}
                  className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                    p.checked_in
                      ? 'bg-emerald-100 text-emerald-700 border border-emerald-300'
                      : 'bg-[#C99A2E] text-black hover:bg-black hover:text-white'
                  }`}
                >
                  {p.checked_in ? 'Checked In ✓' : 'Check In'}
                </button>
              </div>
            ))}

            {!searchLoading && searchTerm && participants.length === 0 && (
              <p className="text-xs text-gray-500 text-center py-4">No participants found matching "{searchTerm}"</p>
            )}
          </div>
        </div>

      </div>
    </main>
  );
}
