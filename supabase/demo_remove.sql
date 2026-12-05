-- Removes the temporary demo data. Only the demo_ tables are deleted; real data is not touched.
begin;
drop table if exists public.demo_transactions;
drop table if exists public.demo_accounts;
drop table if exists public.demo_categories;
commit;
notify pgrst, 'reload schema';
