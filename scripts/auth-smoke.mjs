// Checks sign-up, login and account deletion against the real Supabase project.
// Run: npm run smoke:auth   (reads .env.local). Leaves nothing behind: the test account deletes itself.
import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) {
  console.error('Fill in .env.local first (see .env.example).');
  process.exit(1);
}

const client = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const domain = process.env.SMOKE_EMAIL_DOMAIN ?? 'example.com';
const email = `habitsetters.smoke.${Date.now()}@${domain}`;
const password = 'Smoke-test-1234';
const meta = { display_name: 'Smoke Test', date_of_birth: '1990-01-01', accepted_terms: true, marketing: false };

// A refusal only counts if the server answered. A network failure is not a refusal.
const refused = (result) => Boolean(result.error) && !/fetch failed|network/i.test(result.error.message);

let failed = 0;
const check = (name, pass, detail = '') => {
  if (!pass) failed += 1;
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${pass || !detail ? '' : `: ${detail}`}`);
};

const a = client();
const signUp = await a.auth.signUp({ email, password, options: { data: meta } });
check('sign-up works', !signUp.error, signUp.error?.message);
check(
  'signed in right away (Confirm email is off)',
  Boolean(signUp.data?.session),
  'no session: turn off Confirm email in Authentication > Sign In / Providers > Email',
);

if (signUp.data?.session) {
  const profile = await a.from('profiles').select('display_name, role, onboarded').single();
  check('profile was created by the database', profile.data?.display_name === 'Smoke Test', profile.error?.message);
  check('new members are not coaches', profile.data?.role === 'member');

  const promote = await a.from('profiles').update({ role: 'coach' }).eq('id', signUp.data.user.id).select();
  check('a member cannot make themselves coach', refused(promote) || (!promote.error && promote.data?.length === 0));

  const rename = await a.from('profiles').update({ display_name: 'Renamed' }).eq('id', signUp.data.user.id).select();
  check('a member can change their display name', rename.data?.[0]?.display_name === 'Renamed', rename.error?.message);

  await a.auth.signOut();
  const b = client();
  const login = await b.auth.signInWithPassword({ email, password });
  check('log in works', !login.error, login.error?.message);
  const wrong = await client().auth.signInWithPassword({ email, password: 'wrong-password-1' });
  check('wrong password is refused', refused(wrong), wrong.error?.message);

  const del = await b.rpc('delete_my_account');
  check('account deletion works', !del.error, del.error?.message);
  const after = await client().auth.signInWithPassword({ email, password });
  check('deleted account cannot log in', refused(after), after.error?.message);
}

const young = await client().auth.signUp({
  email: `habitsetters.smoke.young.${Date.now()}@${domain}`,
  password,
  options: { data: { ...meta, date_of_birth: '2015-01-01' } },
});
check('under-18 sign-up is refused', refused(young), young.error?.message ?? 'sign-up was accepted');
const noTerms = await client().auth.signUp({
  email: `habitsetters.smoke.terms.${Date.now()}@${domain}`,
  password,
  options: { data: { ...meta, accepted_terms: false } },
});
check('sign-up without accepting terms is refused', refused(noTerms), noTerms.error?.message ?? 'sign-up was accepted');

console.log(failed === 0 ? '\nAll checks passed.' : `\n${failed} check(s) failed.`);
process.exit(failed === 0 ? 0 : 1);
