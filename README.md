# PhishGuard

One project, one domain: the **public marketing site** (`/`), the **private scanner app** (`/app/*`) and the
**serverless API** (`/api/*`), all backed by Supabase.

> **AI / contributor onboarding:** Before editing, read [`AI_START_HERE.md`](./AI_START_HERE.md) first, then [`AI_PROJECT_STATE.md`](./AI_PROJECT_STATE.md) and [`AGENTS.md`](./AGENTS.md). If resuming interrupted work, read [`HANDOVER.md`](./HANDOVER.md). These docs cover OpenCode, Cursor AI, Google Antigravity (and other compatible agents), token-efficient startup, production-safety rules, and current task state.

```
src/marketing/   public pages (from the Figma design): home, features, how it works, pricing, about, contact, privacy, terms
src/pages/auth/  login, signup, password reset, two-factor challenge
src/pages/       the app: dashboard, scanner, history, billing, settings, benchmark (admin only)
src/auth/        AuthProvider + route guards (RequireAuth, RequireAdmin)
api/             Vercel serverless functions: scan, contact, account-delete, benchmark, health
engine/          the detection engine and its tests (unchanged logic from the original project)
scripts/         local dev servers
```

## Run it on your laptop

```bash
npm install
cp .env.example .env.local        # then paste your Supabase service-role key (see below)
npm run dev                        # web on http://localhost:5173, API on :3001
npm test                           # 29 tests: engine + API
```

## Environment variables

| Name | Where | Secret? |
|---|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | browser | No, public by design |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | server (Vercel env / `.env.local`) | No |
| `SUPABASE_SERVICE_ROLE_KEY` | server **only** | **Yes. Never prefix with `VITE_`, never commit.** |

Get the service-role key from Supabase → Project Settings → API Keys (the "secret" key).

## Deploy (Vercel)

1. Push this folder to a GitHub repo, then in Vercel choose **Add New → Project** and import it (framework: Vite is detected).
2. Add the five environment variables above (Production + Preview).
3. Add your domain `phishguard.co.za` under Project → Domains.
4. `vercel.json` already sets the SPA fallback and security headers (CSP, HSTS, no framing).

## One-time Supabase dashboard settings (cannot be done from code)

1. **Authentication → URL Configuration:** Site URL `https://phishguard.co.za`; add redirect URLs
   `https://phishguard.co.za/**` and `http://localhost:5173/**`.
2. **Authentication → Emails → SMTP:** set up a custom sender (e.g. Resend, Brevo, Postmark). The built-in sender
   is heavily rate-limited and will block real signups.
3. **Authentication → Sign In / Providers:** keep "Confirm email" on; set minimum password length to 8.
4. **First platform admin:** sign up in the app, turn on two-factor in Settings → Security, then in the SQL editor:
   ```sql
   insert into public.platform_admins (user_id, role)
   select id, 'super_admin' from auth.users where email = 'you@example.com';
   ```
   Admin features need a two-factor session; the benchmark page then appears in the sidebar.

## How a scan works (and why the limits can't be bypassed)

Browser → `POST /api/scan` with the user's session token → server verifies it → runs the engine → calls
`start_scan` **as the user** (the database atomically enforces the monthly allowance) → saves the result with
`complete_scan` using the service role (a user cannot call this) → if saving fails, `fail_scan` refunds the scan.
The browser never receives or sends a role, plan or organisation permission the database doesn't re-check.

## Not built yet (by design)

- Online payments (database is ready: `subscriptions`, `billing_events`, `billing_enabled` flag).
- Business / organisation dashboard (database and RPCs are ready: `create_organisation`, `create_invitation`, …).
