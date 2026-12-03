# PurkuPro AI

Mobile web app for PurkuPro Oy (demolition, Vantaa). Install it on the phone from the browser ("Add to home screen").

- **Hours:** log each day once. It makes the monthly sheet for the office and the client's TUNTILAPPU. Paid and client hours are kept apart. Works without signal and sends later.
- **Client sign-off:** the client gets an email link, checks the hours and signs with a finger. They don't need an account. The signed copy is emailed to both sides.
- **Machines and repairs:** hour meter and service due, problem reports with a photo, and the mechanic starts and fixes them. Fix notes go into the machine's memory.
- **AI repair assistant:** each machine has one. It reads that machine's repair history and notes, and it can look at a photo.
- **Chat:** a whole-company chat, plus work-site chats that only the office can start. Each message has a Translate button.
- Finnish, Estonian, English and Russian. Every table is split by company, so later it can serve other companies too.

## Roles

| Role | Sees |
|---|---|
| Worker (regular) | Own hours, own client sheets, chat. No machines or repairs. |
| Operator | Same, plus machines, repair reports, the repair assistant, and adding machines. |
| Mechanic | Same as operator, plus starting and fixing repairs. |
| Office | Everything: everyone's hours and sheets, settings, inviting people, starting site chats. |

A person marked as developer (`profiles.is_dev`, set in the SQL editor) gets a "try the app as" switch in the menu. It changes their own role, so they see exactly what that role sees.

## How it's built

| Part | What |
|---|---|
| App | React + TypeScript + Vite, installable PWA (`src/`) |
| Database, logins, photos, live chat | [Supabase](https://supabase.com) (Postgres with row level security), `supabase/migrations/` |
| Server functions | Supabase Edge Functions (`supabase/functions/`): `ai-assistant`, `translate`, `send-sheet`, `sign-sheet`, `invite-user` |
| AI | Claude API (`claude-opus-5-5`) |
| Email | [Resend](https://resend.com) |

## Set up (one time)

1. **Supabase:** create a project at supabase.com, in an EU region (for example Frankfurt).
2. **Database:** in the Supabase SQL editor, run `supabase/migrations/0001_init.sql`, then `0002_grants.sql`, then `0003_roles.sql`, then `0005_typed_sites.sql`, then `0006_bug_reports.sql`, `0007_storage.sql`, `0008_work_cars.sql`, `0009_chat_push.sql`, then `supabase/seed.sql`.
3. **Logins:** go to Authentication, then Sign In / Providers. Turn **off** "Allow new users to sign up", because the office invites people. Under URL Configuration, set Site URL to the app's address.
4. **Your office user:** in Authentication, then Users, choose "Add user" and enter your email and a password. Then run the commented `insert into profiles ...` at the bottom of `seed.sql` with your email and name.
5. **Server functions:** with the [Supabase CLI](https://supabase.com/docs/guides/cli):
   ```sh
   supabase link --project-ref YOUR-PROJECT-REF
   supabase secrets set ANTHROPIC_API_KEY=... RESEND_API_KEY=... MAIL_FROM="PurkuPro <tunnit@purkupro.fi>" APP_URL=https://your-app-address OFFICE_EMAIL=toimisto@purkupro.fi
   supabase functions deploy ai-assistant translate send-sheet invite-user
   supabase functions deploy sign-sheet --no-verify-jwt   # the client opens it without logging in
   ```
   You can leave out `RESEND_API_KEY` at first. In that case, the app shows the signing link so you can send it yourself.
6. **Host the app:** import this repository on [Vercel](https://vercel.com) or Netlify. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, which you'll find under Project settings, then API. `vercel.json` and `public/_redirects` are already set up so links like `/sign/...` work.
7. **First steps in the app:** sign in, open the round initials at the top right, then Settings. Add sites with the client's email and how often they sign. Add machines, then invite people. Each person gets an email to set their password.

## Develop

```sh
cp .env.example .env.local   # fill in your Supabase URL and anon key
npm install
npm run dev
```

Access-rule tests run in plain Postgres: `PGHOST=... PGUSER=postgres supabase/tests/run_local.sh`. CI runs them, the app build, and a `deno check` of the functions on every pull request.

## Still to do

- Payroll export in the format of **Joosep** (PurkuPro's accounting program). For now the office exports a generic CSV.
- Edit and deactivate people, sites and machines (for now only adding is possible).
- Chat messages typed with no signal are not yet queued. Hours are.
- Push notifications for new repairs and chat messages.

## Chat notifications (one-time)

1. Run `0009_chat_push.sql` (setup page: "Notifications").
2. In the app as a developer: settings (initials) > Notification setup > Make notification keys.
3. Put `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `PUSH_SECRET` in Vercel > Settings > Environment Variables, then redeploy.
4. Run the SQL line the setup screen shows in Supabase (stores the push address and secret in `private.push_config`).
5. Everyone taps "Turn on notifications" in Chat. On iPhone the app must be opened from the home-screen icon (iOS 16.4+).

### Problem reports to GitHub (one-time)

Each "Report a problem" from the app opens a GitHub issue labelled `app-report` (and notifies developers' phones), so it can be picked up and fixed.

1. Run `supabase/migrations/0011_bug_alerts.sql` (after 0009). The setup page has it as "Problem reports to Claude".
2. On GitHub, make a fine-grained token: Settings > Developer settings > Fine-grained tokens > Generate. Repository access: only `purkupro-ai`. Permissions: Issues, Read and write.
3. In Vercel, add it as the environment variable `GITHUB_TOKEN`, then redeploy.

### Office adds people in the app (one-time)

Settings > Add person makes the login (with a starting password) and the profile in one step, through `/api/add-person`. Only office (boss) users can use it.

1. In Supabase: Project Settings > API Keys > copy the **secret** key (or the legacy `service_role` key).
2. In Vercel: add it as the environment variable `SUPABASE_SERVICE_ROLE_KEY`, then redeploy. It stays on the server; never put it in the app or share it.
