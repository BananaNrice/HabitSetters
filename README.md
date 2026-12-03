# HabitStackers

iOS app for Coach Cher's HABITSTACKERS membership. Expo (React Native), TypeScript, Expo Router, Supabase.

## Run it

```bash
npm install
npx expo start
```

Open it on your iPhone with Expo Go (scan the QR code), or press `i` for the iOS simulator.

Without a Supabase project the app runs in **demo mode** (development only): sign-up and log-in accept any valid input and nothing is saved.

## Connect Supabase

1. Create a **dev** project (keep production separate).
2. Copy `.env.example` to `.env.local` and fill in the URL and publishable key.
3. Apply the schema: `npx supabase link --project-ref <ref>` then `npx supabase db push`.
4. Make the coach account: sign up in the app, then in the SQL editor run
   `update public.profiles set role = 'coach' where id = '<user id>';`
5. Restart with `npx expo start --clear`.

## Checks

```bash
npm run check   # typecheck, lint, tests (including row level security)
```

## Layout

| Path | What |
|---|---|
| `src/app/(auth)` | Welcome, log in, sign up |
| `src/app/(tabs)` | Today, Stack, Community, Me |
| `src/lib` | Auth, Supabase client, validation, stack rules |
| `supabase/migrations` | Database schema and security rules |
| `tests` | Logic and security tests |

## Status

Working: navigation, sign-up validation with 18+ check and consent boxes, log in and out, account deletion, Today check-offs with reward pop-up (sample tasks, not saved).

Not built yet: onboarding, saving check-ins, journal, calendar, reflect days, monthly check-in, content page, announcements, direct chat, payment, profile editing, privacy screen, data download, Terms and Privacy pages, error and offline states, report and block.
