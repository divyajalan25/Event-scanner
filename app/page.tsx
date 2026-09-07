import Link from 'next/link';

export default function HomeHub() {
  return (
    <main className="min-h-screen bg-[#F8F9FA] text-[#111827] flex flex-col justify-between selection:bg-[#D4AF37]/30 font-sans">
      {/* Top Header */}
      <header className="w-full border-b border-gray-200 bg-white/80 backdrop-blur-md sticky top-0 z-50 px-8 py-4 flex items-center justify-between shadow-sm">
        <span className="text-xs font-black tracking-widest text-[#C99A2E] uppercase">
          Hostel Administrative Council
        </span>
        <span className="text-xs font-bold uppercase text-gray-500 tracking-wider">
          VIT Bhopal University
        </span>
      </header>

      {/* Hero Section */}
      <section className="max-w-4xl mx-auto px-6 py-16 text-center my-auto">
        <div className="inline-block mb-4 px-4 py-1 rounded-full bg-[#D4AF37]/10 text-[#C99A2E] text-xs font-black tracking-widest uppercase border border-[#D4AF37]/20">
          Batch Edition 2026
        </div>
        <h1 className="text-5xl md:text-7xl font-black tracking-tight text-gray-900 mb-4">
          MISTER &amp; <span className="text-[#C99A2E]">MISS</span>
        </h1>
        <p className="text-base md:text-lg text-gray-600 max-w-xl mx-auto mb-10 font-medium">
          Choose a portal below to access the public gate scanner or manage event student passes.
        </p>

        {/* Navigation Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-2xl mx-auto">
          {/* Gate Scanner Card */}
          <Link
            href="/scanner"
            className="group bg-white p-8 rounded-2xl border border-gray-200 shadow-md hover:shadow-xl hover:border-[#C99A2E] transition-all text-left flex flex-col justify-between relative overflow-hidden"
          >
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-blue-600 group-hover:bg-[#C99A2E] transition-colors" />
            <div>
              <span className="text-xs font-bold text-blue-600 uppercase tracking-wider block mb-1">Public Access</span>
              <h2 className="text-2xl font-black text-gray-900 mb-2">Gate Scanner</h2>
              <p className="text-sm text-gray-500">Scan digital QR passes at entry points and inspect live metrics.</p>
            </div>
            <span className="mt-6 inline-flex items-center text-sm font-bold text-gray-900 group-hover:text-[#C99A2E]">
              Launch Scanner &rarr;
            </span>
          </Link>

          {/* Admin Portal Card */}
          <Link
            href="/admin"
            className="group bg-white p-8 rounded-2xl border border-gray-200 shadow-md hover:shadow-xl hover:border-[#C99A2E] transition-all text-left flex flex-col justify-between relative overflow-hidden"
          >
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-gray-900 group-hover:bg-[#C99A2E] transition-colors" />
            <div>
              <span className="text-xs font-bold text-[#C99A2E] uppercase tracking-wider block mb-1">Restricted</span>
              <h2 className="text-2xl font-black text-gray-900 mb-2">Admin Portal</h2>
              <p className="text-sm text-gray-500">Upload participant CSV files, trigger ticket dispatch, and monitor logs.</p>
            </div>
            <span className="mt-6 inline-flex items-center text-sm font-bold text-gray-900 group-hover:text-[#C99A2E]">
              Open Admin &rarr;
            </span>
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-gray-200 bg-white py-6 text-center text-xs text-gray-500">
        <p className="font-bold text-gray-700">Mister &amp; Miss • Batch Edition 2026</p>
      </footer>
    </main>
  );
}
