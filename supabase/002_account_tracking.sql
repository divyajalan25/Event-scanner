-- Run in Supabase -> SQL Editor. Safe to run more than once.
-- Remembers WHICH mailbox sent each email (0 = first mailbox, 1 = second mailbox),
-- so the app can switch to the second mailbox after the first reaches its daily limit.
alter table public.attendees
  add column if not exists email_sent_via smallint;

-- Check: should show the column
select column_name, data_type
  from information_schema.columns
 where table_schema = 'public' and table_name = 'attendees' and column_name = 'email_sent_via';
