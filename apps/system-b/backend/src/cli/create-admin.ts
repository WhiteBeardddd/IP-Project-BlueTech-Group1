/**
 * Creates the first HRMS_ADMIN account (everyone else is created via POST /users).
 *
 *   pnpm create-admin admin@bluetech.local "a-strong-password"
 *
 * Reads SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY from the root .env or environment.
 */
import '../trust-system-ca.js';
import { createClient } from '@supabase/supabase-js';
import bcrypt from 'bcryptjs';
import { HRMS_DB_SCHEMA, type Database } from '@bluetech/shared';

try {
  process.loadEnvFile('../../../.env');
} catch {
  // No .env file; rely on the environment.
}

const [email, password, fullName = 'HRMS Admin'] = process.argv.slice(2);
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

const db = createClient<Database, typeof HRMS_DB_SCHEMA>(url.replace(/\/+$/, ''), key, {
  db: { schema: HRMS_DB_SCHEMA },
  auth: { persistSession: false },
});
const { data, error } = await db
  .from('users')
  .insert({
    email: email.toLowerCase(),
    password: await bcrypt.hash(password, 10),
    role: 'HRMS_ADMIN',
    full_name: fullName,
  })
  .select('id, email, role')
  .single();

if (error) {
  console.error(
    error.code === '23505' ? `A user with email ${email} already exists.` : error.message,
  );
  process.exit(1);
}
console.log(`Created ${data.role} ${data.email} (${data.id})`);
