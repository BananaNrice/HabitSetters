# HabitSetters

iOS app for Coach Cher's HABITSETTERS membership. Expo (React Native), TypeScript, Expo Router, Supabase.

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

Working: sign-up with 18+ check and consent boxes, log in and out, account deletion, onboarding, Today check-offs with reward pop-up and total days stacked, journal with sharing off by default, month calendar.

Check-ins, journal entries and onboarding answers are saved **on the phone only** (`src/lib/store.tsx`) until Supabase is connected. They are not encrypted by the app, so use test data. The stack is still a sample.

Not built yet: reflect days and monthly check-in, content page, announcements, direct chat, payment, reminders, profile editing, full privacy screen, data download, Terms and Privacy pages, error and offline states, report and block.

## Design

All screens follow the Option D mockup. See [DESIGN.md](DESIGN.md).
