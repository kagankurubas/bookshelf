# Public demo account

The login screen's "Try the demo" button signs visitors into one shared Supabase user. Its credentials ship in the client bundle (`VITE_DEMO_EMAIL`, `VITE_DEMO_PASSWORD`), so treat the account as public: every restriction is enforced by the server.

| What | Where it's enforced |
| --- | --- |
| Demo identity | `app_metadata.is_demo = true` (JSON boolean). Only `service_role` can write `app_metadata`; `user_metadata` is never trusted. |
| Read-only data | Restrictive insert/update/delete RLS policies on all six user tables (`is_demo_session()`, migration 016). The app doesn't use Storage. |
| Email, password, phone and `user_metadata` locked | A `BEFORE UPDATE` trigger on `auth.users`. It applies on every Auth path, the Admin API included. |
| No MFA enrollment | A `BEFORE INSERT` trigger on `auth.mfa_factors`. |
| No account deletion | `delete-account` returns 403 `DEMO_ACCOUNT`. |
| No AI quota use | `ai-chat` returns `DEMO_AI_DISABLED` before the quota is touched. |

## What the server can't enforce

- **The account is public.** Anyone can sign in and read its data.
- **Anyone can call `signOut()` with the default global scope through the Auth API.** That revokes every demo refresh token. Other visitors stay signed in until their access token expires (1 hour by default). The app itself signs demo users out with `scope: 'local'`.
- **Password-reset and confirmation emails can still be requested.** Use an address nobody receives mail at (e.g. `@example.com`). The trigger blocks any password change through a reset link anyway.
- **Sign-in volume is limited only by Supabase's per-IP auth rate limits.**
- **A future GoTrue release that rewrites `encrypted_password` on sign-in (a hash upgrade) would break demo login.** The integration tests sign in repeatedly on the latest CLI in CI, so they should catch it first.

## Seeding

```bash
# .env.demo.local (git-ignored): SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DEMO_EMAIL, DEMO_PASSWORD
npm run seed:demo                     # local stack
npm run seed:demo -- --allow-remote   # any non-local URL; prints the target first

# Production: keep its values in their own git-ignored file, so the local
# .env.demo.local stays pointed at the local stack. Values given with
# --env-file win over .env.demo.local; an empty key stops the run.
node --env-file=.env.demo.production.local scripts/demo/cli.js --allow-remote
```

- **Each run:**
  1. **Find the user.**
     - If there's no user with `DEMO_EMAIL`, the script creates one with `DEMO_PASSWORD`.
     - An existing demo user is never updated (the trigger would reject it anyway), and `DEMO_PASSWORD` isn't needed.
     - An existing account with that email but without the demo flag is refused, and nothing is written.
  2. **Replace the data:** delete the demo user's data, then insert 15 public-domain classics, notes and one example Book Assistant conversation.
- **Why the flag is set in a second step:** GoTrue updates the row again while creating it, so the script creates the user with `app_metadata.demo_pending` and sets `is_demo` once creation is done. If a run dies in between, the next run finds the `demo_pending` user and finishes flagging it, instead of refusing it as a real account.

## Rotating the password

```bash
DEMO_PASSWORD='<new password>' npm run seed:demo -- --rotate                 # local stack
# Production: put the new password in .env.demo.production.local first.
node --env-file=.env.demo.production.local scripts/demo/cli.js --rotate --allow-remote
```

1. The script deletes the demo user. The trigger doesn't block deletes, and the cascades remove its data.
2. It recreates the user with the new password and reseeds. The user id changes and every demo session ends.
3. At the same time, update `VITE_DEMO_PASSWORD` in Netlify and redeploy. Until then the button signs in with the old password and fails.

## Rollout (production)

1. **Push migration 016,** following `docs/agents/supabase-migrations.md`.
2. **Paste the updated `ai-chat` and `delete-account`** into the Dashboard (Edge Functions).
3. **Seed:** create `.env.demo.production.local` with the production `SUPABASE_URL`, a fresh random `DEMO_PASSWORD`, `DEMO_EMAIL` and the `service_role` key (Dashboard → Project Settings → API Keys), then run `node --env-file=.env.demo.production.local scripts/demo/cli.js --allow-remote`. Afterwards, empty the `SUPABASE_SERVICE_ROLE_KEY` line again.
4. **Verify on production before the button exists:**
   - A regular user can add, edit and delete a book, and sign in and refresh as usual.
   - The demo user (signed in by hand) can read everything but can't write. Updates and deletes change nothing; inserts fail.
   - The demo user can't change its password or email, `delete-account` answers 403, and `ai-chat` answers `DEMO_AI_DISABLED`.
   - Three demo sign-ins in a row and a token refresh all work.

   If anything fails, roll back (below) and don't go on.
5. **Go live:** set `VITE_DEMO_EMAIL` and `VITE_DEMO_PASSWORD` in Netlify and redeploy.
6. **Check by hand in a browser:** the button, the banner, a blocked action, the assistant drawer, and sign-out.

## Rollback

- **Hide the button:** remove the two Netlify env vars and redeploy. The server restrictions stay in place.
- **Edge Functions:** paste the previous `ai-chat` and `delete-account` back from git history.
- **Demo user:** delete it in the Dashboard (Authentication), or with `auth.admin.deleteUser`. The cascades remove its data.
- **Server side,** only with explicit approval, like any production migration. Apply this as a new migration, so the history stays linear:

```sql
drop trigger if exists protect_demo_user_mfa on auth.mfa_factors;
drop trigger if exists protect_demo_user on auth.users;
drop function if exists public.protect_demo_user_mfa();
drop function if exists public.protect_demo_user();
-- 18 policies: "Demo session cannot {insert,update,delete} <table>" for
-- libraries, books, book_libraries, notes, ai_conversations, ai_messages.
do $$
declare t text; c text;
begin
  foreach t in array array['libraries','books','book_libraries','notes','ai_conversations','ai_messages'] loop
    foreach c in array array['insert','update','delete'] loop
      execute format('drop policy if exists %I on %I', 'Demo session cannot ' || c || ' ' || t, t);
    end loop;
  end loop;
end $$;
drop function if exists public.is_demo_session();
```

- **Before the policies are dropped, take the demo user away first** (delete it, or remove the Netlify vars), so the account is never writable while it's public.
- **The walls:** the SQL-injection wall flags dynamic `execute` in migrations. If this rollback is ever applied as a migration, write the 18 `drop policy` statements out instead of the loop.
