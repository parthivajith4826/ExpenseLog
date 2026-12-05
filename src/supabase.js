import { createClient } from '@supabase/supabase-js';
import { createDemoClient } from './demo';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const LOGIN_EMAIL = import.meta.env.VITE_LOGIN_EMAIL;
// https://<ref>.supabase.co -> the project's page in the Supabase dashboard (used on the "database paused" screen)
const ref = (url || '').match(/^https:\/\/([a-z0-9]+)\.supabase\.co/i)?.[1];
export const SUPABASE_PROJECT_URL = ref ? `https://supabase.com/dashboard/project/${ref}` : 'https://supabase.com/dashboard';
export const configured = Boolean(url && key && LOGIN_EMAIL);

// persistSession: false -> the PIN is asked every time the page is opened or reloaded.
const realClient = configured
  ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: true } })
  : null;
export let supabase = realClient;

// demo mode (temporary): swaps every database call over to the demo_* tables
export let isDemo = false;
export function startDemo() {
  isDemo = true;
  supabase = createDemoClient(url, key);
}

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
