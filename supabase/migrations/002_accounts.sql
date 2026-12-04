-- Upgrade for an EXISTING database (made with the first version of schema.sql).
-- Paste ALL of this into Supabase -> SQL Editor -> New query -> Run. Safe to run more than once.
--
-- What it does:
--   1. Adds an "accounts" table (Parthiv and Ajith are created from your existing data).
--   2. Moves every entry from the fixed person column to an account.
--   3. Removes what is no longer used: recurring payments, reconcile history, categories,
--      and the phone SMS inbox (if an earlier version of this file added it).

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
drop function if exists public.ingest_sms(text);
drop function if exists public.set_sms_token(text);
drop function if exists public.sms_link_ready();
drop table if exists public.inbox;
drop table if exists public.app_secrets;


-- ---------- Security: only the signed-in user ----------
alter table public.accounts enable row level security;
drop policy if exists "signed in only" on public.accounts;
create policy "signed in only" on public.accounts for all to authenticated using (true) with check (true);
grant select, insert, update, delete on public.accounts to authenticated;

commit;

-- Check: every account with its number of entries
select a.name, count(t.id) as entries
from public.accounts a left join public.transactions t on t.account_id = a.id
group by a.name order by a.name;
