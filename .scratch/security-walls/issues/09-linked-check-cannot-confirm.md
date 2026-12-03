# 09: The --linked wall can't get past the Supabase CLI's production confirmation

**Status:** needs-triage

**What happens:** `npm run check:security -- --linked` fails the "Production migration history (--linked)" wall, even when run from a separate terminal outside Claude Code:

```
Confirmation required: Run a SQL statement (target: project bookshelf (...) · production).
This run can't ask because it is running in agent mode. Nothing was changed.
```

The wall runs `supabase db query --linked --output json ...` through `spawnSync` with piped stdio, so the CLI has no TTY to prompt on and refuses.

**What was done instead (2026-12-03, demo-mode):** the user ran the two queries (`schema_migrations` versions, `pg_policies`) in the Supabase SQL Editor, and the results were compared with the migrations by hand: no drift.

**Constraints:** don't pass `--yes` or any other flag that skips the confirmation; the confirmation is the point. Options to weigh:

- Run the CLI with inherited stdio, so the human sees and answers the prompt, and read the JSON from a temp file instead of stdout.
- Document the SQL Editor queries as the manual path, and have the wall accept a pasted export.

**Also uncovered:** neither the wall nor the manual check compares production's functions (`pg_proc`, `prosecdef`) or execute grants with the migrations. The security-definer/RPC audit only covers the migrations.
