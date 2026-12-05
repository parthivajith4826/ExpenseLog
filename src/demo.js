// TEMPORARY demo mode: unlocking with the word "demo" shows made-up data from the demo_* tables
// (supabase/demo.sql). It never signs in, so the database's own security keeps the real tables closed.
import { createClient } from '@supabase/supabase-js';

export const DEMO_CODE = 'demo';

export function createDemoClient(url, key) {
  const anon = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'demo-no-login' } });
  return {
    from: (table) => anon.from(`demo_${table}`),
    auth: { signOut: async () => {} },
  };
}
