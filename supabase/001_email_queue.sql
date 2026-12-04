-- =====================================================================
-- Run this in Supabase -> SQL Editor. Safe to run more than once.
-- =====================================================================

-- STEP A (run this ALONE first): look for registration numbers that only
-- differ by upper/lower case or spaces. It must return ZERO rows.
-- If it returns rows, fix/delete the duplicates before continuing.
--
--   select upper(btrim(registration)) as reg, count(*)
--   from public.attendees
--   group by 1 having count(*) > 1;

-- STEP B: new columns used by the email queue
alter table public.attendees
  add column if not exists email_claimed_at timestamptz,
  add column if not exists email_attempts   integer not null default 0,
  add column if not exists email_last_error text,
  add column if not exists email_sent_at    timestamptz;

-- For emails that were already sent before this change
update public.attendees
   set email_sent_at = coalesce(email_sent_at, now())
 where email_sent = true and email_sent_at is null;

-- STEP C: registration number is ALWAYS stored as UPPERCASE without spaces
update public.attendees
   set registration = upper(btrim(registration))
 where registration <> upper(btrim(registration));

create or replace function public.normalize_registration()
returns trigger
language plpgsql
as $$
begin
  new.registration := upper(btrim(new.registration));
  return new;
end;
$$;

drop trigger if exists attendees_normalize_registration on public.attendees;
create trigger attendees_normalize_registration
  before insert or update of registration on public.attendees
  for each row execute function public.normalize_registration();

-- STEP D: "claim" function. It picks unsent emails and locks them so two
-- workers can never send the same email at the same time.
create or replace function public.claim_pending_emails(
  batch_size    int,
  stale_minutes int,
  max_attempts  int,
  only_regs     text[] default null
)
returns table (
  registration   text,
  name           text,
  email          text,
  hash_string    text,
  email_attempts int
)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  return query
  with picked as (
    select a.registration
      from public.attendees a
     where a.email is not null
       and a.email_sent = false
       and a.email_attempts < max_attempts
       and (a.email_claimed_at is null
            or a.email_claimed_at < now() - make_interval(mins => stale_minutes))
       and (only_regs is null or a.registration = any(only_regs))
     order by a.email_attempts, a.registration
     limit batch_size
       for update skip locked
  )
  update public.attendees t
     set email_claimed_at = now(),
         email_attempts   = t.email_attempts + 1
    from picked
   where t.registration = picked.registration
  returning t.registration::text, t.name::text, t.email::text,
            t.hash_string::text, t.email_attempts;
end;
$$;

-- Only the server (service_role key) may call it
revoke all on function public.claim_pending_emails(int, int, int, text[]) from public, anon, authenticated;
grant execute on function public.claim_pending_emails(int, int, int, text[]) to service_role;

-- Check: registration should be the primary key (should show 1 row)
select a.attname as primary_key_column
  from pg_index i
  join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
 where i.indrelid = 'public.attendees'::regclass and i.indisprimary;
