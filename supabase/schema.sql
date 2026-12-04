-- Expense Log database: for a NEW, empty Supabase project.
-- Paste this whole file into Supabase -> SQL Editor -> New query, then press "Run".
-- (Already have the old version? Run migrations/002_accounts_and_auto_entry.sql instead.)

-- 1. Accounts: the people whose money is in the bank account. Add / rename / archive them in the app.
create table if not exists public.accounts (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (length(trim(name)) > 0),
  color           text not null default '#3b82f6',
  monthly_budget  numeric(12, 2) check (monthly_budget is null or monthly_budget > 0),
  archived        boolean not null default false,
  sort_order      int not null default 0,
  created_at      timestamptz not null default now()
);

-- 2. Every money entry
--    type = 'in'       -> money received into this account
--    type = 'out'      -> money spent from this account
--    type = 'transfer' -> money moved from account_id to to_account_id (bank total unchanged)
create table if not exists public.transactions (
  id             uuid primary key default gen_random_uuid(),
  date           date not null,
  account_id     uuid not null references public.accounts (id) on delete restrict,
  to_account_id  uuid references public.accounts (id) on delete restrict,
  type           text not null check (type in ('in', 'out', 'transfer')),
  amount         numeric(12, 2) not null check (amount > 0),
  note           text,
  created_at     timestamptz not null default now(),
  constraint transfer_target_ok check (
    (type = 'transfer') = (to_account_id is not null)
    and (to_account_id is null or to_account_id <> account_id)
  )
);
create index if not exists transactions_date_idx on public.transactions (date);
create index if not exists transactions_account_idx on public.transactions (account_id);

-- 3. Inbox: bank SMS sent automatically from the phone, waiting to be added
create table if not exists public.inbox (
  id              uuid primary key default gen_random_uuid(),
  raw_text        text not null check (length(raw_text) <= 2000),
  status          text not null default 'new' check (status in ('new', 'added', 'ignored')),
  transaction_id  uuid references public.transactions (id) on delete set null,
  received_at     timestamptz not null default now()
);
create index if not exists inbox_status_idx on public.inbox (status, received_at);

-- 4. Secret the phone uses (RLS on, no policies = not readable through the API)
create table if not exists public.app_secrets (
  key    text primary key,
  value  text not null
);
alter table public.app_secrets enable row level security;

create or replace function public.ingest_sms(text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_token text := coalesce(current_setting('request.headers', true), '{}')::json ->> 'x-sms-token';
  v_id uuid;
begin
  if v_token is null or not exists (select 1 from public.app_secrets where key = 'sms_token' and value = v_token) then
    raise exception 'invalid token' using errcode = '28000';
  end if;
  if $1 is null or length(trim($1)) = 0 then
    raise exception 'empty message';
  end if;
  insert into public.inbox (raw_text) values (left($1, 2000)) returning id into v_id;
  return v_id;
end $$;

create or replace function public.set_sms_token(p_token text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if p_token is null or length(p_token) < 24 then raise exception 'token too short'; end if;
  insert into public.app_secrets (key, value) values ('sms_token', p_token)
  on conflict (key) do update set value = excluded.value;
end $$;

create or replace function public.sms_link_ready() returns boolean
language sql security definer set search_path = public as $$
  select exists (select 1 from public.app_secrets where key = 'sms_token');
$$;

revoke all on function public.ingest_sms(text) from public;
revoke all on function public.set_sms_token(text) from public, anon;
revoke all on function public.sms_link_ready() from public, anon;
grant execute on function public.ingest_sms(text) to anon, authenticated;
grant execute on function public.set_sms_token(text) to authenticated;
grant execute on function public.sms_link_ready() to authenticated;

-- 5. Security: only a signed-in user (the PIN login) can read or change data.
alter table public.accounts     enable row level security;
alter table public.transactions enable row level security;
alter table public.inbox        enable row level security;

drop policy if exists "signed in only" on public.accounts;
drop policy if exists "signed in only" on public.transactions;
drop policy if exists "signed in only" on public.inbox;

create policy "signed in only" on public.accounts     for all to authenticated using (true) with check (true);
create policy "signed in only" on public.transactions for all to authenticated using (true) with check (true);
create policy "signed in only" on public.inbox        for all to authenticated using (true) with check (true);

grant select, insert, update, delete on public.accounts, public.transactions, public.inbox to authenticated;
