// Turns any error into one of a few kinds, each with its own screen and plain words.
//   offline      the device has no internet
//   unreachable  online, but the database does not answer (Supabase project paused or down)
//   session      the sign-in ran out: unlock again
//   update       the database is missing a table / column: a migration was not run
//   server       the database answered with some other error
export function errorKind(e) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
  const msg = String(e?.message || e || '');
  const code = String(e?.code || '');
  const status = Number(e?.status || 0);
  if (/failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(msg)) return 'unreachable';
  if (status === 401 || /jwt|token.*expired|not authenticated|invalid claim/i.test(msg) || code === 'PGRST301') return 'session';
  if (code === '42P01' || code === '42703' || /^PGRST20[0-5]$/.test(code) || /does not exist|schema cache|could not find the/i.test(msg)) return 'update';
  return 'server';
}

/** Text to copy when asking for help. Never includes keys or the PIN. */
export function errorDetails(e, where = '') {
  return [
    `Where: ${where || window.location.hash || '/'}`,
    `When: ${new Date().toLocaleString('en-IN')}`,
    `Online: ${navigator.onLine}`,
    `Error: ${e?.message || String(e)}`,
    e?.code ? `Code: ${e.code}` : '',
    e?.details ? `Details: ${e.details}` : '',
    e?.hint ? `Hint: ${e.hint}` : '',
    e?.stack ? `\n${String(e.stack).split('\n').slice(0, 6).join('\n')}` : '',
  ].filter(Boolean).join('\n');
}

/** A short sentence for small, inline errors (saving one entry, etc.). */
export function friendlyMessage(e) {
  switch (errorKind(e)) {
    case 'offline': return "You're offline. Nothing was saved. Try again when you're back online.";
    case 'unreachable': return "Couldn't reach the database. Nothing was saved. Check your internet and try again.";
    case 'session': return 'The app was locked. Unlock it and try again.';
    case 'update': return 'The database needs an update (see Settings). Nothing was saved.';
    default: return `Couldn't save: ${e?.message || e}`;
  }
}
