-- Spending categories (Food, Travel, Bills, ...).
-- Paste ALL of this into Supabase -> SQL Editor -> New query -> Run. Safe to run more than once.
-- Run it after 002_accounts.sql. A new project made with schema.sql already has this.

begin;

create table if not exists public.categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) > 0),
  color       text not null default '#64748b',
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);

-- a starting set; rename, recolour or delete them in the app (Settings -> Categories)
insert into public.categories (name, color, sort_order)
select v.name, v.color, v.sort_order
from (values
  ('Food',      '#f97316', 1),
  ('Groceries', '#10b981', 2),
  ('Travel',    '#3b82f6', 3),
  ('Bills',     '#8b5cf6', 4),
  ('Shopping',  '#ec4899', 5),
  ('Health',    '#ef4444', 6),
  ('Family',    '#f59e0b', 7),
  ('Other',     '#64748b', 8)
) as v (name, color, sort_order)
where not exists (select 1 from public.categories);

-- each spending entry can have one category; deleting a category just clears it on the entries
alter table public.transactions add column if not exists category_id uuid references public.categories (id) on delete set null;
create index if not exists transactions_category_idx on public.transactions (category_id);

alter table public.categories enable row level security;
drop policy if exists "signed in only" on public.categories;
create policy "signed in only" on public.categories for all to authenticated using (true) with check (true);
grant select, insert, update, delete on public.categories to authenticated;

commit;

select name, color from public.categories order by sort_order;
