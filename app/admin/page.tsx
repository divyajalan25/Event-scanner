'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';

// Force dynamic rendering so Vercel doesn't try to statically prerender this page
export const dynamic = 'force-dynamic';

// Initialize Supabase client
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const supabase = createClient(supabaseUrl, supabaseAnonKey);

interface Participant {
  id: string;
  name: string;
  registration_number: string;
  email: string;
  checked_in: boolean;
}

export default function AdminPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  // Fetch participants or search database
  const handleSearch = async (query: string) => {
    setSearchTerm(query);
    if (!query.trim()) {
      setParticipants([]);
      return;
    }

    setLoading(true);
    const { data, error } = await supabase
      .from('participants') // Replace with your actual Supabase table name if different
      .select('*')
      .or(`name.ilike.%${query}%,registration_number.ilike.%${query}%`)
      .limit(10);

    if (error) {
      console.error('Error fetching participants:', error);
    } else {
      setParticipants(data || []);
    }
    setLoading(false);
  };

  // Mark participant as checked in
  const handleCheckIn = async (id: string, currentStatus: boolean) => {
    const newStatus = !currentStatus;
    const { error } = await supabase
      .from('participants')
      .update({ checked_in: newStatus })
      .eq('id', id);

    if (error) {
      setMessage(`Failed to update status: ${error.message}`);
    } else {
      setMessage(`Status updated successfully!`);
      setParticipants(
        participants.map((p) => (p.id === id ? { ...p, checked_in: newStatus } : p))
      );
      setTimeout(() => setMessage(''), 3000);
    }
  };

  return (
    <main style={{ minHeight: '100vh', backgroundColor: '#050505', color: '#ffffff', padding: '24px 16px', fontFamily: 'Arial, sans-serif' }}>
      <div style={{ maxWidth: '600px', margin: '0 auto' }}>
        
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '32px' }}>
          <p style={{ color: '#D4AF37', fontSize: '11px', fontWeight: 'bold', letterSpacing: '2px', textTransform: 'uppercase', margin: '0 0 8px 0' }}>
            Gate Scanner & Admin Portal
          </p>
          <h1 style={{ fontSize: '24px', fontWeight: '900', margin: '0' }}>
            Mister &amp; Miss <span style={{ color: '#D4AF37' }}>2026</span>
          </h1>
        </div>

        {/* Search Bar */}
        <div style={{ marginBottom: '24px' }}>
          <input
            type="text"
            placeholder="Search by Name or Registration No..."
            value={searchTerm}
            onChange={(e) => handleSearch(e.target.value)}
            style={{
              width: '100%',
              padding: '14px 16px',
              backgroundColor: '#111111',
              border: '1px solid #333333',
              borderRadius: '8px',
              color: '#ffffff',
              fontSize: '15px',
              outline: 'none',
              boxSizing: 'border-box'
            }}
          />
        </div>

        {/* Notification Message */}
        {message && (
          <div style={{ padding: '10px 14px', backgroundColor: '#1A180E', border: '1px solid #C99A2E', borderRadius: '6px', color: '#D4AF37', fontSize: '13px', marginBottom: '16px', textAlign: 'center' }}>
            {message}
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <p style={{ textAlign: 'center', color: '#888888', fontSize: '14px' }}>Searching database...</p>
        )}

        {/* Results List */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {participants.map((p) => (
            <div key={p.id} style={{ backgroundColor: '#101010', border: '1px solid #222222', borderRadius: '10px', padding: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <p style={{ margin: '0 0 4px 0', fontSize: '16px', fontWeight: 'bold', color: '#ffffff' }}>{p.name}</p>
                <p style={{ margin: '0 0 4px 0', fontSize: '13px', color: '#D4AF37', fontWeight: 'bold' }}>{p.registration_number}</p>
                <p style={{ margin: '0', fontSize: '11px', color: '#777777' }}>{p.email || 'No email provided'}</p>
              </div>
              <button
                onClick={() => handleCheckIn(p.id, p.checked_in)}
                style={{
                  padding: '10px 16px',
                  backgroundColor: p.checked_in ? '#1E291E' : '#C99A2E',
                  color: p.checked_in ? '#4ADE80' : '#000000',
                  border: p.checked_in ? '1px solid #22543D' : 'none',
                  borderRadius: '6px',
                  fontWeight: 'bold',
                  fontSize: '12px',
                  cursor: 'pointer',
                  textTransform: 'uppercase',
                  whiteSpace: 'nowrap'
                }}
              >
                {p.checked_in ? 'Checked In ✓' : 'Check In'}
              </button>
            </div>
          ))}

          {!loading && searchTerm && participants.length === 0 && (
            <p style={{ textAlign: 'center', color: '#666666', fontSize: '14px' }}>No participants found matching "{searchTerm}"</p>
          )}
        </div>

      </div>
    </main>
  );
}
