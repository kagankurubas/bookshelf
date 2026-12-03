# Public demo account (demo-mode)

Status: ready-for-agent

## Problem Statement

A visitor who wants to see what BookShelf does has to sign up, confirm an email and add books before the app shows anything worth looking at. There is no way to look around first.

A shared demo account fixes that, but its credentials ship in the client bundle, so anyone can sign in as it and call the Supabase Auth API, PostgREST and the Edge Functions directly. Hiding buttons protects nothing. Without server-side limits, one visitor could change the demo password and lock everyone else out, delete the account, vandalise its books, or use up the Book Assistant's daily Gemini quota, which is shared by all users.

## Solution

The login screen gets a "Try demo" button that signs the visitor into one dedicated demo user whose credentials come from build-time env vars. The demo user sees a seeded Main library of about 15 public-domain books and one example Book Assistant conversation. A small "Demo mode" banner stays visible.

Everything the demo user does is read-only, enforced by the server:

- Restrictive RLS policies reject every insert, update and delete by the demo session on all user tables.
- Triggers on Supabase Auth tables reject changes to the demo user's email, password, phone and user metadata, and block MFA enrollment.
- `delete-account` refuses the demo user.
- `ai-chat` refuses the demo user before it touches the quota.

The client checks before every write too, so a blocked action shows a clear TR/EN message instead of failing silently. A repeatable seed script creates the demo user and its data. Changing the demo password is a separate, explicit rotation step.

## User Stories

1. As a visitor, I want a "Try demo" button on the login screen, so that I can explore the app without creating an account.
2. As a visitor, I want the demo to open on a populated Main library, so that I see the shelf, cards, table, stats and Reading Recap with real-looking data.
3. As a visitor, I want a visible "Demo mode" banner, so that I know I'm in a shared, read-only account.
4. As a visitor, when I try to add, edit, move or delete something, I want a clear message in my UI language (TR/EN) saying the demo is read-only, so that I don't think the app is broken.
5. As a visitor, I want my blocked action to leave the screen unchanged, so that I never see a change that didn't actually save.
6. As a visitor, I want to open the Book Assistant and read an example conversation, so that I understand what the assistant does.
7. As a visitor, when I try to send a message to the Book Assistant, I want a clear TR/EN message saying the assistant is off in the demo, so that I know why it doesn't reply.
8. As a visitor, I want to sign out of the demo without ending other visitors' demo sessions.
9. As a visitor, I want the demo button to sign me in even right after other visitors have used it, so that the demo works every time.
10. As the app owner, I want the demo password, email, phone and user metadata to be unchangeable by anyone holding a demo session, even through the Auth API directly, so that no visitor can take over or lock the account.
11. As the app owner, I want password-reset links for the demo account to be useless, so that the reset flow can't change the password either.
12. As the app owner, I want MFA enrollment blocked for the demo account, so that no visitor can lock others out with a second factor.
13. As the app owner, I want `delete-account` to refuse the demo user, so that no visitor can delete the account or its data.
14. As the app owner, I want every insert/update/delete by a demo session rejected by RLS on all user tables, so that the demo data can't be changed through PostgREST.
15. As the app owner, I want the demo user unable to spend any of the shared Gemini quota, so that the demo never takes the assistant away from real users.
16. As the app owner, I want demo status to come only from server-controlled `app_metadata`, so that no user can make themselves (or anyone else) a demo user, or escape demo status.
17. As a regular user, I want the demo restrictions to have no effect on my account, whatever my `app_metadata` or `user_metadata` contain.
18. As a regular user on a shared browser, I want my unsent offline books and cached data neither shown to nor synced by a demo session, and kept for me when I come back.
19. As a visitor on a browser a regular user used before, I want to see only demo data, never that user's cached books or queued records.
20. As the app owner, I want a seed script I can run repeatedly that leaves exactly the same demo data each time, so that I can restore the demo with one command.
21. As the app owner, I want the seed script to refuse to run against a non-local Supabase unless I explicitly confirm the target, so that I can't hit production by accident.
22. As the app owner, I want the seed script to refuse an existing account with the demo email that isn't flagged as demo, so that it never takes over a real user.
23. As the app owner, I want rotating the demo password to be a separate, explicit, documented step, so that a routine re-seed never needs to change the password.
24. As the app owner, I want the demo button hidden when the demo env vars aren't set, so that local and preview builds without a demo account show no broken button.
25. As the app owner, I want the seeded data to contain no real personal data.
26. As a developer, I want integration tests that prove each server-side restriction against the local Supabase stack, so that a later migration can't silently reopen one.
27. As a developer, I want the security walls to understand restrictive policies, so that `check:security` stays green and still catches a restrictive policy that is malformed.
28. As a developer, I want a test that would fail if a GoTrue upgrade starts rewriting a protected `auth.users` column on sign-in or refresh, so that a broken demo login is caught in CI before production.

## Implementation Decisions

### Demo identity

- A user is a demo user only when `app_metadata.is_demo` is the JSON boolean `true`. Only the service role can write `app_metadata`. `user_metadata` is never consulted.
- **Null-safe check:** a new SQL helper, security invoker and stable, reads the claim from `auth.jwt()` and compares it as jsonb to `'true'::jsonb`. It doesn't cast to boolean, so a missing `app_metadata`, a missing key, `false`, a string such as `"true"` or `"yes"`, an anon request (null JWT) and the service role all count as not demo, and a malformed value can't raise a cast error that would break a regular user's writes.
- **JWT vs. live lookup:** RLS reads the claim from the JWT. Demo status is set when the user is created and never toggled, so a stale token isn't a concern. The two Edge Functions read `app_metadata` from `auth.getUser()`, which is server-verified.
- The client reads `user.app_metadata.is_demo === true` from the session, for UX only.

### RLS (new migration)

- For each of `libraries`, `books`, `book_libraries`, `notes`, `ai_conversations` and `ai_messages`, add one `as restrictive` policy each for insert (with check), update (using + with check) and delete (using). Each requires "not a demo session".
- The existing permissive "users manage own …" policies stay unchanged. Select gets no restrictive policy.
- Because the policies are restrictive, they can only narrow access, and non-demo users see no change.
- INSERT by a demo session fails with `42501`. UPDATE and DELETE fail silently (0 rows, no error), which is why the client checks first (see Client).
- `ai_daily_usage` stays policyless. Only the service role reaches it.
- `schema.sql` is updated to the new target state.

### Auth-table triggers (same migration)

- **`auth.users`:** a `BEFORE UPDATE` trigger raises when the old row is a demo user and any of `email`, `encrypted_password`, `phone`, `email_change`, `phone_change` or `raw_user_meta_data` is distinct from the old value.
  - It compares column by column with `IS DISTINCT FROM`. Every other column is untouched, including `last_sign_in_at`, `updated_at`, the recovery/confirmation token columns and `raw_app_meta_data`.
  - This applies to every path GoTrue takes, including the Admin API. That's intended, and it's why the seed script never updates the user (see Seed script).
  - The trigger reads the demo flag from the row's `raw_app_meta_data`, not from a JWT, using the same null-safe text comparison.
- **`auth.mfa_factors`:** a `BEFORE INSERT` trigger raises when the factor's user is a demo user.
- No trigger blocks `DELETE` on `auth.users`. The rotation step needs it, and only the service role can delete users.
- **Unverified:** whether the trigger functions must be `security definer` to run as `supabase_auth_admin`. This gets settled empirically against the local stack. If they must be, they go into the walls' `securityDefinerFunctions` exceptions with a reason, with a pinned `search_path` and execute revoked from `public`, `anon` and `authenticated`.
- **Sign-in and token refresh:**
  - Password sign-in updates only `last_sign_in_at` and `updated_at` on `auth.users`.
  - Token refresh writes `auth.sessions` and `auth.refresh_tokens`, not the protected columns.
  - **Known residual risk:** if a future GoTrue version rehashes passwords on sign-in, the `encrypted_password` check would break demo login. The integration tests below run on the latest CLI in CI and would catch that early. The fix would be a rotation (recreating the user).

### Edge Functions

- **`ai-chat`:** right after `getUser()`, before the request body is read and before `try_consume_ai_quota`, a demo user gets `{ error: 'DEMO_AI_DISABLED' }` with status 200 (the same wire pattern as `DAILY_LIMIT_REACHED`). The new code is kept in sync with the client's AI chat wire errors. The quota wall's ordering rule (quota before any insert/fetch) is unaffected.
- **`delete-account`:** right after `getUser()`, a demo user gets `{ error: 'DEMO_ACCOUNT' }` with status 403. The service-role client is never created for it.
- **Deployment:** both functions are pasted into the Dashboard by hand, as today. That's a manual step for the user, and nothing hosted is touched by this work.

### Seed script

- A Node script in the scripts folder, run locally. It reads `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DEMO_EMAIL` and `DEMO_PASSWORD` from the environment or a local env file, never `VITE_`-prefixed service variables.
- It refuses a non-localhost URL unless an explicit confirmation flag is passed, and prints the target host before writing.
- Its core is an exported function taking a service-role client and options, so the integration tests can call it directly.
- **Steps on every run:**
  1. **Find the user by email.**
     - If no user has the demo email, create one with the email, password, `email_confirm: true` and `app_metadata.demo_pending: true`, then set `is_demo: true` in a second call. GoTrue updates the new row during creation, which the trigger would reject if the row were already flagged.
     - If one exists with `demo_pending` but not `is_demo` (a run that died between the two calls), finish flagging it. Only the service role can write `app_metadata`, so no visitor can fake this.
     - If one exists with the demo flag, leave it alone: no password, email or metadata update.
     - If one exists without the demo flag, stop with an error and write nothing.
  2. **Replace the data.** With the service role, delete the demo user's libraries, books and AI conversations; children go through the existing cascades. Then insert the seed data.
- **Seed data:**
  - One Main library (`is_default: true`) with two shelf rows.
  - 15 public-domain classics with real titles and authors only: no covers or ISBN lookups needed, no personal data. They cover all four statuses and several categories, with ratings, page counts, a few tags and a few notes. Start/finish dates are spread over the current and previous year, so the stats, yearly chart and Reading Calendar have content.
  - One short AI conversation (two user/assistant exchanges) recommending a book based on the seeded library. It's written in English and is clearly sample content.
- **Password rotation:** a separate, explicit flag, documented in the README.
  1. Delete the demo user through the Admin API (no trigger blocks deletes; cascades remove its data).
  2. Recreate it with the new password from the environment.
  3. Reseed.
  - The user id changes and every existing demo session ends.
  - The runbook notes that `VITE_DEMO_PASSWORD` must be updated in Netlify and the site redeployed at the same time.
- The demo email should use a domain nobody receives mail at (e.g. `@example.com`), so reset or confirmation emails go nowhere. The README says so.

### Client

- **"Try demo" button:** the login screen shows it only when both `VITE_DEMO_EMAIL` and `VITE_DEMO_PASSWORD` are non-empty. It calls the existing sign-in with those credentials and uses the existing submitting/error states. `.env.example` lists the two vars.
- **Banner:** a compact, non-dismissable "Demo mode" banner shows while a demo user is signed in. For a few seconds after a refused write it shows the read-only message instead, so call sites that swallow errors (shelf drag-and-drop, adding a shelf row) still get a clear message.
- **Read-only gate:**
  - One `isDemoUser(user)` helper and one demo-read-only error type, mapped through the existing save-error handling to a TR/EN message.
  - Every mutating entry point checks before any optimistic local state change and before anything reaches the offline queue. That covers adding books (search, barcode, batch scan, manual), editing, deleting, favouriting, notes, tags, libraries (create, rename, delete, shelf rows), shelf drag-and-drop, and CSV/JSON/Goodreads/StoryGraph import.
  - Read-only actions keep working: export, Reading Recap image export, search, filters.
  - Settings shows "Import" and "Delete account" disabled, with the demo message next to them. The server refuses both anyway.
- **Book Assistant:** the drawer lists and opens the seeded conversation. The composer and "new conversation" are disabled with a TR/EN "the assistant is off in the demo" message. The client maps `DEMO_AI_DISABLED` to the same message in case a request gets through.
- **Sign-out:** a demo user signs out with `scope: 'local'`, so the demo account's other sessions keep their refresh tokens. Regular users keep the current default.

### Shared-browser isolation (offline queue and cached data)

- **Already in place:**
  - Queue records carry `ownerId` and only the signed-in user's records are counted or synced.
  - The REST cache is cleared on `SIGNED_OUT` and whenever a different user than the recorded owner signs in.
  - AI chat history is never cached.
  - The login screen, and so the demo button, only shows when no one is signed in, and the auth session is shared across tabs, so no tab is still signed in as someone else.
- **Change: a demo sign-in no longer purges others' queue records.** Today a sign-in by a different user runs the "remove books owned by others" purge. For a demo sign-in it's skipped, so a regular user whose session expired (with unsent books kept on purpose) still has them after a visitor tries the demo on the same browser. Those records stay invisible and unsynced during the demo because of the owner filter.
- **Change: the queue's UI is hidden in a demo session.** That covers the pending and failed counts, including unowned legacy records, and the sign-out discard prompt. A demo session can never add records (see the read-only gate).
- **Going the other way:**
  - A demo session leaves no queue records behind.
  - Its cached REST reads are cleared when it signs out, or when a regular user signs in after the tab was closed without signing out (owner switch).
  - A regular user signing in after the demo goes through the existing path unchanged, including the purge of other owners' records. That purge removes nothing, since the demo has none.

### Security-definer, RPC and view audit (done during research)

- **Migrations:**
  - The only `security definer` functions are `try_consume_ai_quota` and `refund_ai_quota`. Both take no arguments and only `service_role` can execute them.
  - The five reading-stats RPCs are `security invoker` and read-only.
  - There are no views, no other triggers and no grants beyond these.
  - `pg_graphql` and Realtime both respect RLS, and no table is in a Realtime publication.
  - So no existing RPC lets an authenticated user write or bypass RLS.
- **Production:** whether production matches the migrations has not been checked. That needs the read-only `npm run check:security -- --linked` wall, which reads production's `pg_policies` and migration history, and it only runs with the user's explicit go-ahead (see Further Notes).

### Security walls

- **RLS wall and policy parser:**
  - The migration parser records whether a policy is `as restrictive`.
  - Restrictive policies are exempt from the auth.uid() and parent-table requirements, which only make sense for permissive "owns it" policies.
  - They must reference the demo-session helper, and must not be `for select` or `for all`.
  - A bad-example test covers each rule.
- **Linked-migrations wall:** compares restrictive policies like any other policy.

## Testing Decisions

- **What makes a good test here:** prove the restrictions at the boundary a visitor can actually reach: PostgREST, the Auth API and the served Edge Functions, through real demo sessions on the local stack. Implementation details aren't tested. Per the project's test policy, only the critical flows get tests.
- **Seam:** the existing RLS integration fixture. It gains a helper that creates a signed-in fixture user with given `app_metadata`/`user_metadata`, and seeds rows with the service role. A new `demo-mode` integration test file covers the cases below. CI's `functions serve` already serves both Edge Functions. Local `config.toml` enables TOTP enrollment (hosted Supabase's default), so the MFA lock is tested against a factor type that can actually be enrolled.
- **Integration cases:**
  1. **Reads work:** the demo user can select its seeded libraries, books, book_libraries, notes, AI conversations and messages, and call each reading-stats RPC.
  2. **INSERT is rejected (`42501`):** on all six tables, with no row created (checked with the service role).
  3. **UPDATE and DELETE do nothing:** on all six tables they affect 0 rows, and the service role sees the rows unchanged and still present.
  4. **Null-safety:** regular users can still insert, update and delete their own rows when they have:
     - no `app_metadata.is_demo`
     - `is_demo: false`
     - `is_demo: "yes"` (string)
     - `user_metadata.is_demo: true`
  5. **A user can't make themselves demo:** `updateUser({ data: { is_demo: true } })` from a regular user leaves them writable.
  6. **Account changes are rejected:** `updateUser` with a new password, a new email, or new `user_metadata` fails for the demo user. Signing in with the original password still works afterwards, and the service role sees email and metadata unchanged.
  7. **MFA enrollment fails** for the demo user.
  8. **Repeated sign-ins and refresh:** three demo sign-ins in a row plus `refreshSession()` all succeed, and the demo user can still read afterwards.
  9. **A demo local sign-out doesn't end other sessions:** one demo client signs out with `scope: 'local'` and another demo client can still refresh.
  10. **`delete-account` refuses the demo user:** it returns `DEMO_ACCOUNT` and the user and its data still exist.
  11. **`ai-chat` refuses the demo user without touching anything:** it returns `DEMO_AI_DISABLED`, today's `ai_daily_usage` count is unchanged, and no conversation or message is created. The fake Gemini isn't called.
  12. **Seed script:**
      - The first run creates the user with exactly 15 books and 1 conversation.
      - A second run succeeds against the trigger, still leaves exactly 15 books and 1 conversation, and keeps the user id and the original password working.
      - A run against an existing unflagged user with the demo email fails and writes nothing.
      - Rotation produces a new user id, the new password signs in, the old one doesn't, and the data is reseeded.
- **Prior art:** `tests/integration/rls/*.test.js` with its shared fixture and the `expectInsertRejected`/`expectWriteDenied` helpers, `ai-quota.test.js` for counter assertions, and `tests/integration/ai-chat/` for the served function.
- **Shared-browser queue sequence (unit, real `offlineBookQueue` on fake-indexeddb, prior art: `useOfflineBookQueue.ownership`/`userSwitch` tests):** "regular user A's session expires with unsent books → demo sign-in → demo sign-out → …":
  - During the demo session, A's records are never counted, shown or synced: no `addBookForSync` call carries them.
  - If A signs back in next, A's records are all still there and sync for A.
  - If instead a different regular user B signs in next, the existing purge removes A's records, as it does today.
- **Unit tests (jsdom, mocked Supabase), critical flows only:**
  - `AuthScreen`: the demo button shows and calls sign-in with the env credentials, and is hidden when either var is missing.
  - The app shell: the demo banner shows for a demo user. The blocked-add flow is covered at the seams that own each part: the data hook refuses before Supabase and keeps its state (`useBooks`), the queue refuses before queueing (shared-browser queue test), and the book dialog shows the TR/EN message (`BookModal`).
  - The AI drawer opens the example conversation and keeps the composer off for the demo account.
  - `useAuth`: a demo sign-in doesn't run the queue purge, and demo sign-out uses local scope.
  - The AI chat error mapping covers `DEMO_AI_DISABLED`.
  - The locale test already checks TR/EN key parity.
- **Security walls:** a bad-example test for each new restrictive-policy rule, and the existing "real repo has no failing wall" test.
- **Final run:** `npm test`, `npm run lint`, `npm run build`, `npm run check:security` and `npm run test:integration` against the local stack.

## Out of Scope

- Periodic automatic reset of the demo data. The data can't change, so it isn't needed. Re-seeding by hand remains available.
- Captcha or extra rate limiting on demo sign-in beyond Supabase's per-IP auth limits.
- A separate AI quota for the demo user. The assistant is disabled for it instead.
- Supabase Storage policies: the app doesn't use Storage (covers are text URLs or data URLs in `books.cover_image`).
- Multiple demo accounts, or per-visitor sandboxes where visitors can make changes.
- Pushing the migration, deploying the Edge Functions, creating the hosted demo user or setting Netlify env vars. Those are manual steps for the user after merge.

## Further Notes

**What can't be enforced server-side:**

- **The demo account is public.** Anyone can sign in and read all of its data.
- **Any visitor can call `signOut()` with the default global scope through the Auth API.** That revokes every demo refresh token. Other visitors stay signed in until their access token expires (1 hour by default) and then have to click "Try demo" again.
- **Password-reset and confirmation emails can still be requested for the demo address.** They're harmless: the address can't receive mail, and the trigger blocks any password change through a reset link.
- **Sign-in volume is limited only by Supabase's per-IP auth rate limits.**
- **A future GoTrue release that rewrites `encrypted_password` on sign-in would break demo login.** CI's integration tests on the latest CLI should catch it before production.
- **Whether triggers on `auth.users` and `auth.mfa_factors` behave the same on the hosted project as locally can only be confirmed after the user pushes the migration.** The user should check by hand after the migration is pushed.

**Needs the user's go-ahead (hosted project, read-only):** to finish the audit, run `npm run check:security -- --linked` before or around the migration push. It compares production's policies and migration history with the migrations.

**Manual rollout after merge, by the user:**

1. Push the migration, following `docs/agents/supabase-migrations.md`.
2. Paste the updated `ai-chat` and `delete-account` into the Dashboard.
3. Run the seed script against production with the confirmation flag.
4. **Verify on production before the button goes live:**
   - A regular user can still add, edit and delete a book.
   - The demo user (signed in by hand with the credentials) can read but can't write, change its password, or use `delete-account` or `ai-chat`.
   - Three demo sign-ins in a row and a token refresh all work.
   - A regular user's sign-in and token refresh still work.
   If any of these fails, roll back (below) and don't set the env vars.
5. Set `VITE_DEMO_EMAIL` and `VITE_DEMO_PASSWORD` in Netlify and redeploy.
6. Check by hand in a browser.

**Rollback:**

- **Hide the button:** remove the two Netlify env vars and redeploy. With no button there's no easy entry point, and the server restrictions stay in place.
- **Server side:** a down migration in the runbook (not auto-applied) drops the restrictive policies, both triggers and their functions, and the demo-check helper. Pushing it needs the user's approval, like any production migration.
- **Edge Functions:** paste the previous versions back into the Dashboard. They're unchanged in git history at the merge-base.
- **Remove the demo user and its data:** delete the user with the Admin API. The cascades remove its data.

**Ordering:** deploy the migration and Edge Functions before the client sets the demo env vars, so the button never appears while the server is still open.
