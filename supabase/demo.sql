-- DEMO DATA (temporary feature). Unlock the app with the word  demo  to see it.
-- Paste ALL of this into Supabase -> SQL Editor -> New query -> Run.
-- It only touches tables whose name starts with demo_. Your real tables are not read or changed.
-- Run it again at any time to reset the demo to a clean state.
-- To remove the demo later, run demo_remove.sql.

begin;

drop table if exists public.demo_transactions;
drop table if exists public.demo_accounts;
drop table if exists public.demo_categories;

create table public.demo_accounts (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (length(trim(name)) > 0),
  color           text not null default '#3b82f6',
  monthly_budget  numeric(12, 2) check (monthly_budget is null or monthly_budget > 0),
  archived        boolean not null default false,
  sort_order      int not null default 0,
  created_at      timestamptz not null default now()
);

create table public.demo_categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) > 0),
  color       text not null default '#64748b',
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);

create table public.demo_transactions (
  id             uuid primary key default gen_random_uuid(),
  date           date not null,
  account_id     uuid not null references public.demo_accounts (id) on delete restrict,
  to_account_id  uuid references public.demo_accounts (id) on delete restrict,
  type           text not null check (type in ('in', 'out', 'transfer')),
  amount         numeric(12, 2) not null check (amount > 0),
  note           text,
  category_id    uuid references public.demo_categories (id) on delete set null,
  created_at     timestamptz not null default now(),
  check ((type = 'transfer') = (to_account_id is not null) and (to_account_id is null or to_account_id <> account_id))
);

-- The demo has no login, so the demo tables (and only these) are open to visitors.
alter table public.demo_accounts     enable row level security;
alter table public.demo_categories   enable row level security;
alter table public.demo_transactions enable row level security;
create policy "demo open" on public.demo_accounts     for all to anon using (true) with check (true);
create policy "demo open" on public.demo_categories   for all to anon using (true) with check (true);
create policy "demo open" on public.demo_transactions for all to anon using (true) with check (true);
grant select, insert, update, delete on public.demo_accounts, public.demo_categories, public.demo_transactions to anon;

-- ---------- Sample data (dates are counted back from today) ----------
insert into public.demo_accounts (name, color, monthly_budget, sort_order) values
  ('Rahul', '#3b82f6', 20000, 1),
  ('Priya', '#f59e0b', 15000, 2),
  ('Dad',   '#10b981', null,  3);

insert into public.demo_categories (name, color, sort_order) values
  ('Food', '#f97316', 1), ('Groceries', '#10b981', 2), ('Travel', '#3b82f6', 3), ('Bills', '#8b5cf6', 4),
  ('Shopping', '#ec4899', 5), ('Health', '#ef4444', 6), ('Family', '#f59e0b', 7), ('Other', '#64748b', 8);

with entries (date, account, to_account, type, amount, note, category) as (
  -- starting money
  select current_date - 100, v.account, null, 'in', v.amount, 'Opening balance', null
  from (values ('Rahul', 25000), ('Priya', 18000), ('Dad', 12000)) as v (account, amount)

  union all
  -- salary and pension on the 1st of this month and the two before
  select (date_trunc('month', current_date) - make_interval(months => m))::date, v.account, null, 'in', v.amount, v.note, null
  from generate_series(0, 2) as m
  cross join (values ('Rahul', 42000, 'Salary'), ('Priya', 35000, 'Salary'), ('Dad', 15000, 'Pension')) as v (account, amount, note)

  union all
  -- everyday tea
  select current_date - d, 'Rahul', null, 'out', 15 + (d % 4) * 5, 'Tea', 'Food'
  from generate_series(0, 95) as d

  union all
  -- other spending, repeating every two weeks
  select current_date - d, v.account, null, 'out', v.amount + (d % 5) * 10, v.note, v.category
  from generate_series(0, 95) as d
  join (values
    (0, 'Priya', 850,  'Groceries',    'Groceries'),
    (1, 'Rahul', 500,  'Petrol',       'Travel'),
    (2, 'Dad',   320,  'Medicine',     'Health'),
    (3, 'Priya', 180,  'Lunch',        'Food'),
    (4, 'Rahul', 649,  'Wifi bill',    'Bills'),
    (5, 'Priya', 1250, 'New shoes',    'Shopping'),
    (6, 'Dad',   420,  'Vegetables',   'Groceries'),
    (7, 'Rahul', 780,  'Dinner out',   'Food'),
    (8, 'Priya', 60,   'Bus',          'Travel'),
    (9, 'Dad',   1450, 'Electricity',  'Bills'),
    (10, 'Rahul', 2100, 'Amazon order', 'Shopping'),
    (11, 'Priya', 900, 'Gift for amma', 'Family'),
    (12, 'Rahul', 240, 'Snacks',       'Food'),
    (13, 'Dad',   150, null,           null)
  ) as v (slot, account, amount, note, category) on d % 14 = v.slot

  union all
  -- money moved between people
  select current_date - v.days, v.account, v.to_account, 'transfer', v.amount, v.note, null
  from (values (3, 'Rahul', 'Dad', 3000, 'For hospital visit'), (34, 'Priya', 'Rahul', 1500, 'Shared dinner'), (62, 'Dad', 'Priya', 2000, 'Festival shopping'))
    as v (days, account, to_account, amount, note)
)
insert into public.demo_transactions (date, account_id, to_account_id, type, amount, note, category_id)
select e.date, a.id, b.id, e.type, e.amount, e.note, c.id
from entries e
join public.demo_accounts a on a.name = e.account
left join public.demo_accounts b on b.name = e.to_account
left join public.demo_categories c on c.name = e.category;

commit;

notify pgrst, 'reload schema';

-- Check: balance and number of entries per demo account
select a.name,
       count(t.id) as entries,
       sum(case when t.type = 'in' or t.to_account_id = a.id then t.amount else -t.amount end) as balance
from public.demo_accounts a
join public.demo_transactions t on t.account_id = a.id or t.to_account_id = a.id
group by a.name, a.sort_order
order by a.sort_order;
