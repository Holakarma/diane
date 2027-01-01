---
name: testing-policy
description: >-
  Risk-based unit testing policy for Diane. Use when deciding whether to write
  unit tests for a change, designing test cases, or reviewing test cleanliness
  so only critical functionality is covered without brittle mock-mirror tests.
---

# Risk-Based Testing Policy — Diane

Write **high-signal tests for critical functionality**, not blanket tests for every file. Good tests protect against real regressions and survive internal refactoring; bad tests mirror implementation details and slow every change down.

## Decision Matrix: What to Test vs What NOT to Test

### Tier 1 — MUST Cover with Unit Tests (High Risk / Non-Trivial Logic)
Write focused unit tests when code involves:
1. **State machines, retries, leasing, locking & concurrency**: status transitions, backoff math, lock recovery, overlapping-tick guards, graceful shutdown (`retry-policy`, `ReminderScheduler`, `DispatchDueRemindersUseCase`, `RecoverStuckRemindersUseCase`).
2. **Date/time, timezone & boundary parsing**: UTC conversion, default times, clock-skew tolerance, length limits & safe truncation (`resolve-remind-at-utc`, `date-time`, `format-due-reminder-message`).
3. **Domain invariants & data-loss prevention**: validation boundaries, input normalization that prevents downstream failures (e.g., Telegram 4096-char limit).
4. **External error classification & mapping**: distinguishing retryable vs permanent failures or translating SDK errors to `DomainError` subclasses (`classify-telegram-delivery-error`, `is-unsupported-location-error`).
5. **Security & access control**: auth guards, user ownership checks, tenant isolation.
6. **Bug fixes**: every production bug fix gets 1 targeted regression test reproducing the root cause.

### Tier 2 — DO NOT Unit-Test (Low Risk / High Noise)
Do **not** add unit tests for:
1. **Thin Facades (`*.facade.ts`)** that only forward calls to Use Cases.
2. **Trivial CRUD Use Cases** with no branching, validation, or state transitions (e.g., simple `findById` / `getConfig`).
3. **Pure declarations & wiring**: `*.entity.ts`, `*.dto.ts`, `*.module.ts`, `constants/`, barrel `index.ts`.
4. **Thin wrappers over Node/SDK stdlib** without business logic (e.g., testing that a wrapper around `setTimeout` waits 20ms).
5. **Mock-mirror tests**: tests that mock a dependency and only assert `mock.calledWith(exactArgs)` when there is no transformation or business invariant being verified.
6. **Framework internals**: NestJS DI container behavior, Telegraf decorator wiring, or standard Prisma query generation.

*(Exception: repository tests ARE justified for hand-written raw SQL like `FOR UPDATE SKIP LOCKED` or critical concurrency/lock-clearing invariants — never for routine Prisma CRUD.)*

## Test Hygiene Rules

1. **Test location & boundaries**:
   - Unit tests live in `tests/<filename>.test.ts` next to the file under test (no `index.ts` inside `tests/`).
   - Unit tests MUST respect module Public API boundaries (`@/modules/<feature>`, `@/shared`, `@/infrastructure`).
   - Multi-module end-to-end / integration tests that wire internals across modules belong in `test/integration/*.test.ts`, not inside a single feature's unit test folder.
2. **Behavior over implementation**: assert outputs, state transitions, emitted events, and thrown domain errors — not private helper call counts.
3. **Typed fakes & builders over `as unknown as`**: prefer small `makeX(overrides)` builders and typed in-memory fakes implementing abstract ports (`class FakeRepo extends SomeRepository`) so TypeScript catches contract drift.
4. **Clear Arrange–Act–Assert & descriptive names**: name each `it(...)` after the business rule and consequence (e.g., `"rejects text exceeding REMINDER_MAX_TEXT_LENGTH to prevent Telegram 400 loss"`).
5. **No blanket coverage targets**: never invent tests solely to increase line coverage percentage.
6. **Stack**: use `node:test` and `node:assert/strict` (run with `npm test`).
