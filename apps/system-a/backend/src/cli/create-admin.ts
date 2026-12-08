/**
 * Creates a PORTAL_ADMIN account for the Job Board. Applicants register
 * themselves through POST /auth/register.
 *
 *   pnpm create-admin admin@jobboard.local "a-strong-password" "Admin Name"
 *
 * Reads SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY from the root .env or environment.
 */
import '../trust-system-ca.js';
import { createClient } from '@supabase/supabase-js';
import bcrypt from 'bcryptjs';
import { JOB_BOARD_DB_SCHEMA, type JobBoardDatabase } from '@bluetech/shared';

try {
  process.loadEnvFile('../../../.env');
} catch {
  // No .env file; rely on the environment.
}

const [email, password, fullName = 'Portal Admin'] = process.argv.slice(2);
if (!email || !password) {
  console.error('Usage: pnpm create-admin <email> <password> [full name]');
  process.exit(1);
}
if (password.length < 8) {
  console.error('Password must be at least 8 characters.');
  process.exit(1);
}

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.');
  process.exit(1);
}

const db = createClient<JobBoardDatabase, typeof JOB_BOARD_DB_SCHEMA>(url, key, {
  auth: { persistSession: false },
  db: { schema: JOB_BOARD_DB_SCHEMA },
});
const { data, error } = await db
  .from('accounts')
  .insert({
    email: email.toLowerCase(),
    password: await bcrypt.hash(password, 10),
    full_name: fullName,
    role: 'PORTAL_ADMIN',
    status: 'ACTIVE',
  })
  .select('id, email, role')
  .single();

if (error) {
  console.error(
    error.code === '23505' ? `An account with email ${email} already exists.` : error.message,
  );
  process.exit(1);
}
console.log(`Created ${data.role} ${data.email} (${data.id})`);
