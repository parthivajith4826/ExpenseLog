-- Upgrade for an EXISTING database (made with the first version of schema.sql).
-- Paste ALL of this into Supabase -> SQL Editor -> New query -> Run. Safe to run more than once.
--
-- What it does:
--   1. Adds an "accounts" table (Parthiv and Ajith are created from your existing data).
--   2. Moves every entry from the fixed person column to an account.
--   3. Removes recurring payments, reconcile history and categories (no longer used).
--   4. Adds the "inbox" for bank SMS sent automatically from your phone.

begin;

-- ---------- 1. Accounts ----------
create table if not exists public.accounts (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (length(trim(name)) > 0),
  color           text not null default '#3b82f6',
  monthly_budget  numeric(12, 2) check (monthly_budget is null or monthly_budget > 0),
  archived        boolean not null default false,
  sort_order      int not null default 0,
  created_at      timestamptz not null default now()
);

insert into public.accounts (name, color, sort_order)
select v.name, v.color, v.sort_order
from (values ('Parthiv', '#3b82f6', 1), ('Ajith', '#f59e0b', 2)) as v (name, color, sort_order)
where not exists (select 1 from public.accounts);

-- ---------- 2. Entries -> accounts ----------
alter table public.transactions add column if not exists account_id    uuid references public.accounts (id) on delete restrict;
alter table public.transactions add column if not exists to_account_id uuid references public.accounts (id) on delete restrict;

do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'transactions' and column_name = 'person') then
    update public.transactions t set account_id = a.id
      from public.accounts a
      where t.account_id is null and lower(a.name) = t.person;
    -- old transfers always went to "the other person"
    update public.transactions t set to_account_id = a.id
      from public.accounts a
      where t.type = 'transfer' and t.to_account_id is null
        and lower(a.name) = case t.person when 'parthiv' then 'ajith' else 'parthiv' end;
    alter table public.transactions drop column person;
  end if;
end $$;

alter table public.transactions alter column account_id set not null;
alter table public.transactions drop column if exists recurring_id;
alter table public.transactions drop column if exists category;
alter table public.transactions drop constraint if exists transfer_target_ok;
alter table public.transactions add constraint transfer_target_ok check (
  (type = 'transfer') = (to_account_id is not null)
  and (to_account_id is null or to_account_id <> account_id)
);
create index if not exists transactions_account_idx on public.transactions (account_id);

-- ---------- 3. Remove what is no longer used ----------
drop table if exists public.recurring;
drop table if exists public.reconciliations;

-- ---------- 4. Inbox for bank SMS from the phone ----------
create table if not exists public.inbox (
  id              uuid primary key default gen_random_uuid(),
  raw_text        text not null check (length(raw_text) <= 2000),
  status          text not null default 'new' check (status in ('new', 'added', 'ignored')),
  transaction_id  uuid references public.transactions (id) on delete set null,
  received_at     timestamptz not null default now()
);
create index if not exists inbox_status_idx on public.inbox (status, received_at);

-- Secret the phone uses. RLS on with no policies = not readable through the API at all.
create table if not exists public.app_secrets (
  key    text primary key,
  value  text not null
);
alter table public.app_secrets enable row level security;

-- The phone calls this with the SMS text as the body and the secret in the "x-sms-token" header.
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

-- Only the signed-in app can create or replace the secret.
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

-- ---------- Security: only the signed-in user ----------
alter table public.accounts enable row level security;
alter table public.inbox    enable row level security;
drop policy if exists "signed in only" on public.accounts;
drop policy if exists "signed in only" on public.inbox;
create policy "signed in only" on public.accounts for all to authenticated using (true) with check (true);
create policy "signed in only" on public.inbox    for all to authenticated using (true) with check (true);
grant select, insert, update, delete on public.accounts, public.inbox to authenticated;

commit;

-- Check: every account with its number of entries
select a.name, count(t.id) as entries
from public.accounts a left join public.transactions t on t.account_id = a.id
group by a.name order by a.name;
