-- Expense Log database: for a NEW, empty Supabase project.
-- Paste this whole file into Supabase -> SQL Editor -> New query, then press "Run".
-- (Already have the old version? Run migrations/002_accounts.sql instead.)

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

-- 3. Security: only a signed-in user (the PIN login) can read or change data.
alter table public.accounts     enable row level security;
alter table public.transactions enable row level security;

drop policy if exists "signed in only" on public.accounts;
drop policy if exists "signed in only" on public.transactions;

create policy "signed in only" on public.accounts     for all to authenticated using (true) with check (true);
create policy "signed in only" on public.transactions for all to authenticated using (true) with check (true);

grant select, insert, update, delete on public.accounts, public.transactions to authenticated;
