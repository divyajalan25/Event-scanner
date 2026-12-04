-- Run in Supabase -> SQL Editor. Safe to run more than once.
-- Stores the ACTIVE email design (subject, sender name, HTML) so you can change it
-- for every event from the admin portal without touching any code.
create table if not exists public.email_template (
  id         integer primary key default 1 check (id = 1),   -- always exactly one row
  subject    text not null,
  from_name  text not null default 'Event Team',
  html       text not null,
  updated_at timestamptz not null default now(),
  updated_by text
);

-- Lock the table: with RLS on and no policies, the public (anon) key cannot read or change it.
-- Only the server (service role key) can.
alter table public.email_template enable row level security;

-- Check: should return 0 rows now (the app uses its built-in default until you save your own)
select * from public.email_template;
