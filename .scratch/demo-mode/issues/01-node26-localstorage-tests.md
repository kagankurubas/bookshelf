# 01: Unit tests that touch localStorage fail on Node 25+

**Status:** resolved

`src/hooks/useAuth.test.js` fails 5 tests on `main` too, with `TypeError: Cannot read properties of undefined (reading 'clear')` on `localStorage.clear()`, when run on Node 26. Node 25+ has a built-in global `localStorage` that shadows jsdom's and is undefined without `--localstorage-file`.

CI pins Node 22 and is unaffected. Locally, `NODE_OPTIONS=--no-experimental-webstorage npm test` passes everything.

**Fix options:** pin the local Node version (`.nvmrc` / `engines`), or set the flag for the vitest jsdom project.

**Resolution:** the `app` project in `vite.config.js` passes `execArgv: ['--no-experimental-webstorage']` to its test workers, so jsdom's localStorage is used on any Node version.
