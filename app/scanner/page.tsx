'use client';

import { useEffect, useState, useCallback } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { supabase } from '../supabase';
import Link from 'next/link';

export default function ScannerPage() {
  const [scanResult, setScanResult] = useState<{
    status: 'success' | 'error' | 'already_scanned' | null;
    message: string;
    student?: any;
  }>({ status: null, message: '' });

  const [stats, setStats] = useState({ total: 0, checkedIn: 0 });
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);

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

  const fetchStats = useCallback(async () => {
    const { count: totalCount } = await supabase
      .from('attendees')
      .select('*', { count: 'exact', head: true });

    const { count: scannedCount } = await supabase
      .from('attendees')
      .select('*', { count: 'exact', head: true })
      .eq('is_scanned', true);

    setStats({
      total: totalCount || 0,
      checkedIn: scannedCount || 0,
    });
  }, []);

  useEffect(() => {
    fetchStats();

    const scanner = new Html5QrcodeScanner(
      'reader',
      { fps: 15, qrbox: { width: 220, height: 220 } },
      false
    );

    scanner.render(onScanSuccess, onScanError);

    async function onScanSuccess(decodedText: string) {
      scanner.pause(true);

      const { data: attendee, error } = await supabase
        .from('attendees')
        .select('*')
        .eq('hash_string', decodedText)
        .single();

      if (error || !attendee) {
        setScanResult({
          status: 'error',
          message: '❌ INVALID PASS: Not found.',
        });
      } else if (attendee.is_scanned) {
        setScanResult({
          status: 'already_scanned',
          message: `⚠️ ALREADY SCANNED\n${attendee.scan_timestamp || ''}`,
          student: attendee,
        });
      } else {
        const cleanTimestamp = getReadableTimestamp();

        const { error: updateError } = await supabase
          .from('attendees')
          .update({
            is_scanned: true,
            scan_timestamp: cleanTimestamp,
          })
          .eq('hash_string', decodedText);

        if (updateError) {
          setScanResult({ status: 'error', message: '❌ DB Update Failed.' });
        } else {
          setScanResult({
            status: 'success',
            message: '✅ ENTRY GRANTED',
            student: attendee,
          });
          fetchStats();
        }
      }

      setTimeout(() => {
        setScanResult({ status: null, message: '' });
        scanner.resume();
      }, 2500);
    }

    function onScanError(err: any) {}

    return () => {
      scanner.clear().catch(console.error);
    };
  }, [fetchStats]);

  const handleManualSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setSearching(true);
    const { data, error } = await supabase
      .from('attendees')
      .select('*')
      .or(`name.ilike.%${searchQuery}%,registration.ilike.%${searchQuery}%`);

    if (!error) {
      setSearchResults(data || []);
    }
    setSearching(false);
  };

  const handleManualCheckIn = async (student: any) => {
    if (student.is_scanned) {
      alert(`Participant is already checked in!`);
      return;
    }

    const cleanTimestamp = getReadableTimestamp();

    const { error } = await supabase
      .from('attendees')
      .update({
        is_scanned: true,
        scan_timestamp: cleanTimestamp,
      })
      .eq('registration', student.registration);

    if (error) {
      alert('Failed to check in participant.');
    } else {
      alert(`Successfully checked in ${student.name}!`);
      setSearchResults([]);
      setSearchQuery('');
      fetchStats();
    }
  };

  return (
    <main className="min-h-screen bg-[#F4F5F7] text-gray-900 pb-12 px-3 pt-4 flex flex-col items-center font-sans">
      
      {/* Mobile Top Bar */}
      <div className="w-full max-w-md mb-4 flex justify-between items-center px-1">
        <Link href="/" className="text-xs font-bold text-[#C99A2E] bg-white px-3 py-1.5 rounded-full shadow-sm border border-gray-200">
          &larr; Home
        </Link>
        <span className="text-[11px] font-black uppercase tracking-wider text-gray-500 bg-white px-3 py-1.5 rounded-full shadow-sm border border-gray-200">
          Gate Scanner 📱
        </span>
      </div>

      <div className="w-full max-w-md flex flex-col gap-4">
        
        {/* Sticky Stats Card */}
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm grid grid-cols-2 text-center divide-x divide-gray-100">
          <div>
            <p className="text-[10px] text-gray-400 uppercase font-extrabold tracking-wider">Checked In</p>
            <p className="text-2xl font-black text-emerald-600 mt-0.5">{stats.checkedIn}</p>
          </div>
          <div>
            <p className="text-[10px] text-gray-400 uppercase font-extrabold tracking-wider">Total Passes</p>
            <p className="text-2xl font-black text-[#C99A2E] mt-0.5">{stats.total}</p>
          </div>
        </div>

        {/* Live Camera Scanner Box */}
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-md">
          <div className="flex justify-between items-center mb-3">
            <span className="text-xs font-black uppercase tracking-wider text-gray-700">Camera Feed</span>
            <span className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span> Active
            </span>
          </div>

          <div id="reader" className="overflow-hidden rounded-xl border border-gray-100 bg-gray-50 text-xs"></div>

          {/* Alert / Feedback Popup Banner */}
          {scanResult.status && (
            <div
              className={`mt-3 p-4 rounded-xl text-center font-black text-xs tracking-wide shadow-md transition-all whitespace-pre-line ${
                scanResult.status === 'success'
                  ? 'bg-emerald-600 text-white'
                  : scanResult.status === 'already_scanned'
                  ? 'bg-amber-500 text-white'
                  : 'bg-rose-600 text-white'
              }`}
            >
              <div className="text-sm">{scanResult.message}</div>
              {scanResult.student && (
                <div className="mt-1.5 pt-1.5 border-t border-white/20 text-[11px] font-medium">
                  {scanResult.student.name} ({scanResult.student.registration})
                </div>
              )}
            </div>
          )}
        </div>

        {/* Manual Gate Fallback Search */}
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm">
          <h2 className="text-xs font-black uppercase tracking-wider text-gray-700 mb-2">Manual Gate Search</h2>
          <form onSubmit={handleManualSearch} className="flex gap-2">
            <input
              type="text"
              placeholder="Name or reg number..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-3 text-xs text-gray-900 focus:outline-none focus:border-[#C99A2E]"
            />
            <button
              type="submit"
              disabled={searching}
              className="bg-gray-900 active:scale-95 text-white px-4 py-3 rounded-xl text-xs font-bold shadow-sm transition-transform"
            >
              Find
            </button>
          </form>

          {/* Search Result Rows */}
          {searchResults.length > 0 && (
            <div className="mt-3 flex flex-col gap-2 max-h-48 overflow-y-auto pr-1">
              {searchResults.map((student) => (
                <div
                  key={student.registration}
                  className="bg-gray-50 p-3 rounded-xl border border-gray-200 flex justify-between items-center gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-xs text-gray-900 truncate">{student.name}</p>
                    <p className="text-[10px] text-gray-500 font-medium">{student.registration}</p>
                    <p className="text-[10px] mt-0.5">
                      {student.is_scanned ? (
                        <span className="text-amber-600 font-bold">Already Scanned</span>
                      ) : (
                        <span className="text-emerald-600 font-bold">Ready for Entry</span>
                      )}
                    </p>
                  </div>
                  {!student.is_scanned && (
                    <button
                      onClick={() => handleManualCheckIn(student)}
                      className="bg-emerald-600 active:scale-95 text-white px-3 py-2 rounded-lg text-[11px] font-bold shadow-sm whitespace-nowrap"
                    >
                      Check In
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

      </div>
    </main>
  );
}
