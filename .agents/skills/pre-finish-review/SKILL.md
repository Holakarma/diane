---
name: pre-finish-review
description: >-
  Final engineering self-review checklist for Diane before declaring a task
  complete. Use after implementing non-trivial changes to verify architecture,
  SOLID/KISS/DRY compliance, absence of duplication, test cleanliness, and full
  automated verification.
---

# Pre-Finish Self-Review Checklist

Before finalizing any code change in Diane, inspect `git diff` against these 5 gates. For large or multi-module changes, consider launching a read-only `research` subagent as an independent Architecture Reviewer on the diff.

## 1. Architecture & Boundaries
- [ ] Every new/edited file sits in its proper layer (`domain/`, `application/`, `infrastructure/`, `interfaces/telegram/features/`, `shared/`).
- [ ] No Prisma/SDK/Telegraf/NestJS imports leaked into `domain/`.
- [ ] No deep imports into another module's internals — Public API (`@/modules/<feature>`) only.
- [ ] Telegram UI copy lives in `src/interfaces/telegram/`, not inside `src/modules/`.
- [ ] `TelegramReminderModule` remains last in `TelegramModule` `imports`, and `ChatMessageHandler` remains last in `TelegramReminderModule` `providers`.

## 2. Design Quality (SOLID / KISS / DRY / YAGNI)
- [ ] No "god" service or fat facade/command; each Use Case has one clear responsibility.
- [ ] External SDK errors are mapped to `DomainError` subclasses at the gateway boundary.
- [ ] Control flow is flat (early returns, no unnecessary nesting); no speculative abstractions or unnecessary Value Objects.
- [ ] Repeated branching (>= 3 cases) uses a clean Strategy/lookup table where appropriate.

## 3. Anti-Duplication & Clean Dependencies
- [ ] Checked Node 22 built-ins, `package.json`, and `docs/SHARED_CATALOG.md` before adding new utilities or packages.
- [ ] No copy-pasted validation/parsing/formatting logic across modules.
- [ ] No leftover dead files, unused exports, or unused dependencies.
- [ ] If exports in `src/shared/`, `src/interfaces/telegram/shared/`, or `*.facade.ts` changed, ran `npm run catalog:generate`.

## 4. Test Cleanliness (Risk-Based)
- [ ] Critical paths (Tier 1: state machines, retries/locks, dates/timezones, invariants, error classification, auth, bug regressions) have concise behavioral unit tests.
- [ ] No noisy Tier 2 tests (thin facades, trivial CRUD, DTOs, mock-mirror tests).
- [ ] Tests avoid unnecessary `as unknown as` casts where typed fakes/builders are cleaner.

## 5. Automated Verification
- [ ] Executed `npm run verify` and verified every check passes (or explicitly reported any pre-existing baseline findings if out of scope).
