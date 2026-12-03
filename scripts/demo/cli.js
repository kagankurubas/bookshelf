// npm run seed:demo [-- --rotate] [-- --allow-remote]
// Reads SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DEMO_EMAIL and DEMO_PASSWORD
// from the environment or .env.demo.local (git-ignored). The service-role key
// never goes into a VITE_ variable.
import { createClient } from '@supabase/supabase-js';
import { loadEnv } from 'vite';
import { seedDemo } from './seedDemo.js';

const args = new Set(process.argv.slice(2));
const env = { ...loadEnv('demo', process.cwd(), ''), ...process.env };

function required(name) {
  if (!env[name]) {
    console.error(`[seed:demo] ${name} is not set (environment or .env.demo.local).`);
    process.exit(1);
  }
  return env[name];
}

const url = required('SUPABASE_URL');
const serviceRoleKey = required('SUPABASE_SERVICE_ROLE_KEY');
const email = required('DEMO_EMAIL');
const password = env.DEMO_PASSWORD;

const host = new URL(url).hostname;
const isLocal = host === 'localhost' || host === '127.0.0.1';
console.log(`[seed:demo] target: ${host}${isLocal ? ' (local)' : ''}`);
if (!isLocal && !args.has('--allow-remote')) {
  console.error('[seed:demo] refusing a non-local Supabase without --allow-remote.');
  process.exit(1);
}

const admin = createClient(url, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });

try {
  const result = await seedDemo(admin, { email, password, rotate: args.has('--rotate') });
  console.log(`[seed:demo] ${result.rotated ? 'rotated and ' : ''}${result.created ? 'created' : 'kept'} user ${result.userId}; ${result.books} books, ${result.notes} notes, ${result.conversations} conversation`);
} catch (err) {
  console.error(`[seed:demo] ${err.message}`);
  process.exit(1);
}
