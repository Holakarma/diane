---
name: reuse-discovery
description: >-
  Search-First anti-duplication protocol for Diane. Use BEFORE writing any new
  utility, helper, validator, parser, error mapper, or installing a new npm
  package, to ensure existing Node.js 22 APIs, installed libraries, and project
  helpers are reused instead of duplicated.
---

# Reuse & Anti-Duplication Protocol (Search-First Gate)

Before creating a new utility/helper function or adding a dependency, run this 3-level check in order. Never re-implement functionality that already exists in the runtime, `package.json`, or codebase.

## Level 1: Node.js 22 Standard Library First

Prefer built-in Node.js / Web APIs over custom wrappers or extra npm packages:
- **HTTP requests**: native `fetch` (do not use `axios` for new code).
- **UUIDs / crypto**: `randomUUID()` from `node:crypto` (do not use the `uuid` package).
- **Delays / timeouts**: `setTimeout` from `node:timers/promises`, `AbortSignal.timeout(ms)`.
- **URL parsing / query strings**: built-in `URL` and `URLSearchParams`.
- **Date / timezone formatting**: `Intl.DateTimeFormat`.
- **Tests & assertions**: `node:test` and `node:assert/strict`.

## Level 2: Installed Dependencies (`package.json`)

Read `package.json` before proposing any `npm install`. Check whether an installed dependency already provides the capability (`@nestjs/common`, `@nestjs/config`, `@nestjs/schedule`, `@nestjs/event-emitter`, `telegraf`, `@aws-sdk/client-s3`, `@google/genai`, `prisma`).

Adding a new npm dependency requires:
1. Confirming neither Node 22 nor installed packages solve the problem cleanly.
2. Confirming the dependency is actively maintained, lightweight, and fits Diane's stack.

## Level 3: Existing Project Capabilities

1. Read `docs/SHARED_CATALOG.md` — the auto-generated index of all exports in:
   - `src/shared/`
   - `src/interfaces/telegram/shared/`
   - Every business module's `*.facade.ts`
2. If you are writing a module-local helper (validation, formatting, parsing, error classification), search existing `src/modules/*/utils/` and `src/modules/*/helpers/` first.
3. **Promotion rule**:
   - If a pure helper is needed by **>= 2 business modules** and shares the same reason to change, promote or extend it in `src/shared/` (importing via `@/shared`).
   - If a helper is Telegram-specific and needed by **>= 2 Telegram feature submodules**, place it in `src/interfaces/telegram/shared/`.
   - Do **not** extract coincidental similarity across unrelated domains if it requires adding brittle boolean flags.

## Automated Verification

After changes:
- `npm run check:catalog` — verifies `docs/SHARED_CATALOG.md` is up to date (run `npm run catalog:generate` if you added/changed exports in `shared/` or facades).
- `npm run check:duplication` (`jscpd`) — detects copy-pasted code blocks across `src/`.
- `npm run check:deadcode` (`knip`) — detects unused files, exports, and npm dependencies.
