import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const SUPABASE_URL = url;
export const SUPABASE_KEY = key; // publishable / anon key: safe to show, the data needs a sign-in
export const LOGIN_EMAIL = import.meta.env.VITE_LOGIN_EMAIL;
export const configured = Boolean(url && key && LOGIN_EMAIL);

// persistSession: false -> the PIN is asked every time the page is opened or reloaded.
export const supabase = configured
  ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: true } })
  : null;

// Supabase returns at most 1000 rows per request, so read in pages.
export async function fetchAll(table, orderCol = 'created_at') {
  const size = 1000;
  const rows = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .order(orderCol, { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + size - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < size) break;
  }
  return rows;
}
