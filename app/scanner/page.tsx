'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { Html5Qrcode, CameraDevice } from 'html5-qrcode';
import { supabase } from '../supabase';
import Link from 'next/link';

type Attendee = {
  registration: string;
  name: string | null;
  email: string | null;
  hash_string: string;
  is_scanned: boolean;
  scan_timestamp: string | null;
};

export default function ScannerPage() {
  const [scanResult, setScanResult] = useState<{
    status: 'success' | 'error' | 'already_scanned' | null;
    message: string;
    student?: Attendee;
    timestamp?: string;
  }>({ status: null, message: '' });

  const [stats, setStats] = useState({ total: 0, checkedIn: 0 });
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Attendee[]>([]);
  const [searching, setSearching] = useState(false);

  const [cameras, setCameras] = useState<CameraDevice[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [isScanning, setIsScanning] = useState(false);
  const [cameraError, setCameraError] = useState('');

  const html5QrcodeRef = useRef<Html5Qrcode | null>(null);
  const isScanningRef = useRef(false);
  const processingRef = useRef(false); // true while one scan is being handled (blocks double-scans)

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
    setStats({ total: totalCount || 0, checkedIn: scannedCount || 0 });
  }, []);

  useEffect(() => {
    const statsTimer = setTimeout(fetchStats, 0);
    Html5Qrcode.getCameras()
      .then((devices) => {
        if (devices && devices.length > 0) {
          setCameras(devices);
          const backCam = devices.find((d) =>
            d.label.toLowerCase().includes('back') ||
            d.label.toLowerCase().includes('rear') ||
            d.label.toLowerCase().includes('environment')
          );
          setSelectedCameraId(backCam ? backCam.id : devices[0].id);
        }
      })
      .catch(() => {
        setCameraError('Could not access cameras. Please allow camera permissions.');
      });
    return () => {
      clearTimeout(statsTimer);
      if (html5QrcodeRef.current && isScanningRef.current) {
        html5QrcodeRef.current.stop().catch(() => {});
      }
    };
  }, [fetchStats]);

  const onScanSuccess = useCallback(async (decodedText: string) => {
    // The camera can report the same QR many times per second. Handle only one at a time,
    // otherwise the 2nd read finds the pass "already scanned" and hides the real result.
    if (processingRef.current) return;
    processingRef.current = true;

    try {
      if (html5QrcodeRef.current && isScanningRef.current) {
        try { await html5QrcodeRef.current.pause(true); } catch { /* already paused */ }
      }
      const code = decodedText.trim();
      const cleanTimestamp = getReadableTimestamp();
      const { data: updated, error } = await supabase
        .from('attendees')
        .update({ is_scanned: true, scan_timestamp: cleanTimestamp })
        .eq('hash_string', code)
        .eq('is_scanned', false)
        .select();

      if (error) {
        setScanResult({ status: 'error', message: '❌ DB error. Try again.' });
      } else if (updated && updated.length > 0) {
        setScanResult({ status: 'success', message: '✅ ENTRY GRANTED', student: updated[0], timestamp: cleanTimestamp });
        fetchStats();
      } else {
        const { data: existing, error: fetchError } = await supabase
          .from('attendees')
          .select('*')
          .eq('hash_string', code)
          .maybeSingle();
        if (fetchError || !existing) {
          setScanResult({ status: 'error', message: '❌ INVALID PASS: Not found.' });
        } else if (existing.is_scanned) {
          setScanResult({ status: 'already_scanned', message: '⚠️ ALREADY SCANNED', student: existing, timestamp: existing.scan_timestamp || '' });
        } else {
          setScanResult({ status: 'error', message: '❌ UNKNOWN STATE' });
        }
      }
    } catch (err) {
      console.error(err);
      setScanResult({ status: 'error', message: '❌ Network error. Try again.' });
    }

    // Show the result for 2.5s, then clear it and start scanning again.
    setTimeout(async () => {
      setScanResult({ status: null, message: '' });
      try {
        if (html5QrcodeRef.current && isScanningRef.current) {
          await html5QrcodeRef.current.resume();
        }
      } catch { /* scanner was stopped meanwhile */ }
      processingRef.current = false;
    }, 2500);
  }, [fetchStats]);

  const startScanner = useCallback(async () => {
    if (!selectedCameraId) return;
    setCameraError('');
    if (!html5QrcodeRef.current) {
      html5QrcodeRef.current = new Html5Qrcode('reader');
    }
    try {
      await html5QrcodeRef.current.start(
        selectedCameraId,
        { fps: 15, qrbox: { width: 220, height: 220 } },
        onScanSuccess,
        () => {}
      );
      isScanningRef.current = true;
      setIsScanning(true);
    } catch (err) {
      setCameraError(`Failed to start camera: ${err instanceof Error ? err.message : String(err)}`);
    }
  }, [selectedCameraId, onScanSuccess]);

  const stopScanner = useCallback(async () => {
    if (html5QrcodeRef.current && isScanningRef.current) {
      await html5QrcodeRef.current.stop();
      isScanningRef.current = false;
      setIsScanning(false);
    }
  }, []);

  const handleCameraChange = async (newId: string) => {
    setSelectedCameraId(newId);
    if (isScanning) {
      await stopScanner();
      setTimeout(async () => {
        if (!html5QrcodeRef.current) {
          html5QrcodeRef.current = new Html5Qrcode('reader');
        }
        try {
          await html5QrcodeRef.current.start(
            newId,
            { fps: 15, qrbox: { width: 220, height: 220 } },
            onScanSuccess,
            () => {}
          );
          isScanningRef.current = true;
          setIsScanning(true);
        } catch (err) {
          setCameraError(`Failed to switch camera: ${err instanceof Error ? err.message : String(err)}`);
        }
      }, 300);
    }
  };

  const handleManualSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    // Remove characters that have a special meaning inside a Supabase filter string
    const q = searchQuery.trim().replace(/[,()%_*\\]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!q) return;
    setSearching(true);
    const { data, error } = await supabase
      .from('attendees')
      .select('*')
      .or(`name.ilike.%${q}%,registration.ilike.%${q}%`)
      .limit(25);
    if (!error) setSearchResults(data || []);
    setSearching(false);
  };


  return (
    <>
      <style>{`
        @keyframes scanLine {
          0%   { top: 0%; }
          50%  { top: 88%; }
          100% { top: 0%; }
        }
        @keyframes fadeSlideUp {
          from { opacity: 0; transform: translateY(12px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes popIn {
          0%   { opacity: 0; transform: scale(0.88); }
          70%  { transform: scale(1.04); }
          100% { opacity: 1; transform: scale(1); }
        }
        .scan-line {
          position: absolute;
          left: 0; right: 0;
          height: 2px;
          background: linear-gradient(90deg, transparent, #C99A2E, transparent);
          animation: scanLine 2s ease-in-out infinite;
          box-shadow: 0 0 8px 2px rgba(201,154,46,0.5);
        }
        .fade-up  { animation: fadeSlideUp 0.35s ease both; }
        .pop-in   { animation: popIn 0.3s cubic-bezier(.22,.68,0,1.2) both; }
      `}</style>

      <main className="min-h-screen bg-[#F7F8FA] text-gray-900 pb-20 font-sans">

        {/* ── HERO HEADER ── */}
        <div className="relative overflow-hidden bg-white border-b border-gray-100 shadow-sm">
          {/* Decorative blobs */}
          <div className="absolute -top-10 -right-10 w-48 h-48 rounded-full bg-amber-100/60 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-8 -left-8 w-36 h-36 rounded-full bg-emerald-100/50 blur-2xl pointer-events-none" />

          <div className="relative max-w-md mx-auto px-5 pt-5 pb-4">
            <div className="flex items-center justify-between mb-3">
              <Link
                href="/"
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#C99A2E] bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-full hover:bg-amber-100 transition-colors"
              >
                ← Home
              </Link>

              {/* Live badge */}
              <span className={`inline-flex items-center gap-1.5 text-[10px] font-black px-2.5 py-1 rounded-full border tracking-wide ${
                isScanning
                  ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                  : 'text-gray-400 bg-gray-50 border-gray-200'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${isScanning ? 'bg-emerald-500 animate-pulse' : 'bg-gray-300'}`} />
                {isScanning ? 'SCANNING' : 'STANDBY'}
              </span>
            </div>

            <div className="flex items-end justify-between">
              <div>
                <p className="text-[10px] font-black tracking-widest text-[#C99A2E] uppercase mb-0.5">HAC · VIT Bhopal</p>
                <h1 className="text-xl font-black text-gray-900 leading-tight">Gate Scanner</h1>
                <p className="text-xs text-gray-400 font-medium mt-0.5">Mister &amp; Miss — Batch Edition 2026</p>
              </div>
            </div>
          </div>
        </div>

        {/* ── STATS ROW ── */}
        <div className="max-w-md mx-auto px-4 mt-4">
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: 'Checked In', value: stats.checkedIn, color: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-200', icon: '✅' },
              { label: 'Remaining', value: stats.total - stats.checkedIn, color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-200', icon: '⏳' },
              { label: 'Total', value: stats.total, color: 'text-[#C99A2E]', bg: 'bg-amber-50', border: 'border-amber-200', icon: '🎫' },
            ].map((s) => (
              <div key={s.label} className={`${s.bg} border ${s.border} rounded-2xl p-3 text-center`}>
                <div className="text-base mb-0.5">{s.icon}</div>
                <p className={`text-2xl font-black tabular-nums ${s.color}`}>{s.value}</p>
                <p className="text-[9px] font-bold text-gray-400 uppercase tracking-wide mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>

          {/* Progress bar */}
        </div>


        {/* ── CAMERA SCANNER CARD ── */}
        <div className="max-w-md mx-auto px-4 mt-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-sm overflow-hidden">

            {/* Gold top stripe */}
            <div className="h-1 bg-gradient-to-r from-[#C99A2E] via-amber-400 to-[#C99A2E]" />

            <div className="p-4">
              {/* Section label */}
              <div className="flex items-center gap-2 mb-4">
                <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-base shrink-0">
                  📷
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">QR Scanner</p>
                  <h2 className="text-sm font-black text-gray-900">Camera Feed</h2>
                </div>
              </div>

              {/* Camera controls */}
              <div className="flex gap-2 mb-4">
                <div className="relative flex-1">
                  <select
                    id="camera-select"
                    value={selectedCameraId}
                    onChange={(e) => handleCameraChange(e.target.value)}
                    disabled={cameras.length === 0}
                    className="w-full appearance-none bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 pr-8 text-xs font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-amber-300 focus:border-transparent disabled:opacity-40 cursor-pointer transition"
                  >
                    {cameras.length === 0 ? (
                      <option>Detecting cameras…</option>
                    ) : (
                      cameras.map((cam) => (
                        <option key={cam.id} value={cam.id}>
                          {cam.label || `Camera ${cam.id.slice(0, 6)}`}
                        </option>
                      ))
                    )}
                  </select>
                  <svg className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </div>

                <button
                  id="scanner-toggle-btn"
                  onClick={isScanning ? stopScanner : startScanner}
                  disabled={cameras.length === 0}
                  className={`px-4 py-2.5 rounded-xl text-xs font-black tracking-wide transition-all active:scale-95 disabled:opacity-40 shadow-sm ${
                    isScanning
                      ? 'bg-rose-500 hover:bg-rose-600 text-white shadow-rose-200'
                      : 'bg-gray-900 hover:bg-[#C99A2E] text-white'
                  }`}
                >
                  {isScanning ? '⏹ Stop' : '▶ Start'}
                </button>
              </div>

              {/* Camera error */}
              {cameraError && (
                <div className="mb-4 flex items-start gap-2 px-3 py-2.5 bg-rose-50 border border-rose-200 rounded-xl text-[11px] font-semibold text-rose-600">
                  <span className="shrink-0 mt-px">⚠️</span>
                  <span>{cameraError}</span>
                </div>
              )}

              {/* QR reader — wrapped for the scan-line overlay */}
              <div className="relative rounded-2xl overflow-hidden border-2 border-dashed border-gray-200 bg-gray-50">
                <div id="reader" className="text-xs" />
                {/* Animated scan line only while active */}
                {isScanning && <div className="scan-line" />}
                {/* Corner brackets */}
                {isScanning && (
                  <>
                    <span className="absolute top-2 left-2 w-5 h-5 border-t-2 border-l-2 border-[#C99A2E] rounded-tl-sm" />
                    <span className="absolute top-2 right-2 w-5 h-5 border-t-2 border-r-2 border-[#C99A2E] rounded-tr-sm" />
                    <span className="absolute bottom-2 left-2 w-5 h-5 border-b-2 border-l-2 border-[#C99A2E] rounded-bl-sm" />
                    <span className="absolute bottom-2 right-2 w-5 h-5 border-b-2 border-r-2 border-[#C99A2E] rounded-br-sm" />
                  </>
                )}
              </div>

              {/* Idle placeholder hint */}
              {!isScanning && !cameraError && (
                <p className="text-center text-[11px] text-gray-400 font-medium mt-3">
                  Press <span className="font-black text-gray-700">▶ Start</span> to activate the camera
                </p>
              )}

              {/* Scan result banner */}
              {scanResult.status && (
                <div className={`pop-in mt-4 rounded-2xl p-4 text-center shadow-lg ${
                  scanResult.status === 'success'
                    ? 'bg-gradient-to-br from-emerald-500 to-emerald-700 text-white'
                    : scanResult.status === 'already_scanned'
                    ? 'bg-gradient-to-br from-amber-400 to-amber-600 text-white'
                    : 'bg-gradient-to-br from-rose-500 to-rose-700 text-white'
                }`}>
                  <p className="text-lg font-black tracking-wide">{scanResult.message}</p>
                  {scanResult.student && (
                    <div className="mt-2 pt-2 border-t border-white/20">
                      <p className="text-sm font-bold">{scanResult.student.name}</p>
                      <p className="text-[11px] font-mono opacity-80 mt-0.5">{scanResult.student.registration}</p>
                    </div>
                  )}
                  {scanResult.timestamp && (
                    <p className="mt-1.5 text-[10px] font-medium opacity-75">🕐 {scanResult.timestamp}</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ── MANUAL GATE SEARCH ── */}
        <div className="max-w-md mx-auto px-4 mt-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="h-1 bg-gradient-to-r from-gray-700 via-gray-500 to-gray-700" />

            <div className="p-4">
              <div className="flex items-center gap-2 mb-4">
                <div className="w-8 h-8 rounded-xl bg-gray-100 border border-gray-200 flex items-center justify-center text-base shrink-0">
                  🔍
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">Fallback</p>
                  <h2 className="text-sm font-black text-gray-900">Manual Gate Search</h2>
                </div>
              </div>

              <form onSubmit={handleManualSearch} className="flex gap-2">
                <input
                  type="text"
                  placeholder="Name or registration number…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="flex-1 bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-amber-300 focus:border-transparent transition"
                />
                <button
                  type="submit"
                  disabled={searching}
                  className="bg-gray-900 hover:bg-[#C99A2E] active:scale-95 text-white px-4 py-2.5 rounded-xl text-xs font-black shadow-sm transition-all disabled:opacity-50"
                >
                  {searching ? (
                    <span className="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : 'Find'}
                </button>
              </form>

              {searchResults.length > 0 && (
                <div className="mt-3 flex flex-col gap-2 max-h-64 overflow-y-auto pr-0.5">
                  {searchResults.map((student) => (
                    <div
                      key={student.registration}
                      className={`fade-up rounded-2xl border p-3.5 flex items-start gap-2.5 ${
                        student.is_scanned
                          ? 'bg-amber-50 border-amber-200'
                          : 'bg-emerald-50 border-emerald-200'
                      }`}
                    >
                      {/* Avatar circle */}
                      <div className={`shrink-0 w-9 h-9 rounded-xl flex items-center justify-center text-sm font-black ${
                        student.is_scanned
                          ? 'bg-amber-100 text-amber-600'
                          : 'bg-emerald-100 text-emerald-600'
                      }`}>
                        {student.name?.charAt(0)?.toUpperCase() || '?'}
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-xs text-gray-900 truncate">{student.name}</p>
                        <p className="text-[10px] text-gray-500 font-mono mt-0.5">{student.registration}</p>
                        <p className="text-[10px] mt-1">
                          {student.is_scanned ? (
                            <>
                              <span className="font-black text-amber-600">✅ Checked In</span>
                              {student.scan_timestamp && (
                                <span className="block text-gray-400 font-medium mt-0.5">🕐 {student.scan_timestamp}</span>
                              )}
                            </>
                          ) : (
                            <span className="font-black text-emerald-600">⏳ Not Yet Checked In</span>
                          )}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {searchResults.length === 0 && searchQuery && !searching && (
                <div className="mt-3 text-center py-6 text-gray-400">
                  <div className="text-3xl mb-2">🔎</div>
                  <p className="text-xs font-semibold">No results found</p>
                </div>
              )}
            </div>
          </div>
        </div>

      </main>
    </>
  );
}
