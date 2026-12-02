-- Expense Log database
-- Paste this whole file into Supabase -> SQL Editor -> New query, then press "Run".

-- 1. Recurring payments (rent, Kuri, HDFC, housing loan ...)
create table if not exists public.recurring (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  person      text not null check (person in ('parthiv', 'ajith')),
  type        text not null default 'out' check (type in ('in', 'out')),
  amount      numeric(12, 2) not null check (amount > 0),
  category    text,
  due_day     int check (due_day between 1 and 31),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

-- 2. Every money entry
--    type = 'in'       -> money received into this person's share
--    type = 'out'      -> money spent from this person's share
--    type = 'transfer' -> money moved from "person" to the other person (bank total unchanged)
create table if not exists public.transactions (
  id            uuid primary key default gen_random_uuid(),
  date          date not null,
  person        text not null check (person in ('parthiv', 'ajith')),
  type          text not null check (type in ('in', 'out', 'transfer')),
  amount        numeric(12, 2) not null check (amount > 0),
  note          text,
  category      text,
  recurring_id  uuid references public.recurring (id) on delete set null,
  created_at    timestamptz not null default now()
);
create index if not exists transactions_date_idx on public.transactions (date);

-- 3. Bank balance checks (reconcile)
create table if not exists public.reconciliations (
  id            uuid primary key default gen_random_uuid(),
  date          date not null default current_date,
  bank_balance  numeric(14, 2) not null,
  app_balance   numeric(14, 2) not null,
  note          text,
  created_at    timestamptz not null default now()
);

-- 4. Security: only a signed-in user (the PIN login) can read or change data.
alter table public.recurring       enable row level security;
alter table public.transactions    enable row level security;
alter table public.reconciliations enable row level security;

drop policy if exists "signed in only" on public.recurring;
drop policy if exists "signed in only" on public.transactions;
drop policy if exists "signed in only" on public.reconciliations;

create policy "signed in only" on public.recurring       for all to authenticated using (true) with check (true);
create policy "signed in only" on public.transactions    for all to authenticated using (true) with check (true);
create policy "signed in only" on public.reconciliations for all to authenticated using (true) with check (true);

grant select, insert, update, delete on public.recurring, public.transactions, public.reconciliations to authenticated;
