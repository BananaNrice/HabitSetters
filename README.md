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

## Build for TestFlight

`eas.json` has a `production` profile. EAS builds in the cloud and does not read `.env.local` (it is git-ignored), so the build's settings live in EAS's `production` environment:

```bash
npx eas-cli@latest env:set --environment production --visibility plaintext --name EXPO_PUBLIC_SUPABASE_URL --value https://<project-ref>.supabase.co
npx eas-cli@latest env:set --environment production --visibility plaintext --name EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY --value <publishable key>
npx eas-cli@latest env:set --environment production --visibility plaintext --name EXPO_PUBLIC_PAYMENTS_ENABLED --value 0
```

Turn payments on later with `EXPO_PUBLIC_PAYMENTS_ENABLED=1` and `EXPO_PUBLIC_REVENUECAT_IOS_KEY=appl_...` (never the `test_` key, which crashes release builds).

```bash
npx eas-cli@latest build -p ios --profile production   # first time: the Apple Account Holder signs in when asked
npx eas-cli@latest submit -p ios --latest              # uploads to App Store Connect / TestFlight
```

The build number goes up by itself on each build (`appVersionSource: remote`). Bump `version` in `app.json` for each App Store release.

## Design

All screens follow the Option D mockup. See [DESIGN.md](DESIGN.md).

## Photos and files in chats

One-to-one chats (member to member, and member to coach) take a photo from the library or camera, or a file (PDF, Word, Excel, PowerPoint, text, CSV), up to 10 MB. Files go to the private `chat` Storage bucket in the sender's folder; see `supabase/migrations/20261225000000_chat_attachments.sql` for who can open them. Photos are re-saved as JPEG on the phone first, which drops location data. Code: `src/lib/chat-files.ts`, `src/components/chat-attachment.tsx`.

## Payments (off by default)

Membership is an Apple in-app subscription run through RevenueCat, set up in `src/lib/purchases.ts` and shown from the Join screen. It stays off, and the Join screen says joining isn't available, until both of these are in `.env.local` (or the EAS build's environment):

```bash
EXPO_PUBLIC_REVENUECAT_IOS_KEY=appl_...   # RevenueCat public App Store key, never the secret key
EXPO_PUBLIC_PAYMENTS_ENABLED=1
```

RevenueCat has native code, so test it in a development build (`npx expo run:ios` on the simulator, or `npx eas-cli@latest build --profile development --platform ios`), not Expo Go. The Join screen is our own: it lists the packages in RevenueCat's current offering (Annual first, then Monthly, then any others), shows each App Store price, and lets the member pick one. In RevenueCat, attach each product to the `member` entitlement and add it as a package to the current offering. Every App Store product must be in the same subscription group. For the simulator, a `test_` Test Store key works in debug builds only; TestFlight and the App Store need the `appl_` key. The member's Supabase user id is their RevenueCat app user id. Access to members-only data still comes from `public.memberships`, which only the server writes. The RevenueCat webhook (`supabase/functions/revenuecat-webhook`) keeps it in step with purchases, renewals, cancellations, refunds and expiries.

### Turn on the webhook

1. Apply the schema (`npx supabase db push`), which adds `apply_store_membership`.
2. Make a long random secret, for example `openssl rand -hex 32`, and set it:
   `npx supabase secrets set REVENUECAT_WEBHOOK_SECRET="Bearer <secret>"`
   On the dev project only, also set `REVENUECAT_ALLOW_SANDBOX=1` so TestFlight purchases count.
3. Deploy: `npx supabase functions deploy revenuecat-webhook --no-verify-jwt`
4. In RevenueCat, Integrations > Webhooks: URL `https://<project-ref>.supabase.co/functions/v1/revenuecat-webhook`, Authorization header `Bearer <secret>` (the same value as step 2). Send a test event; the function answers `ignored: test event`.

Memberships use UTC days and end on the day after the Apple expiry time. A TRANSFER event (an Apple ID moving to another account) is not handled; the coach fixes those by hand.
