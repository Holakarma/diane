---
name: solid
description: >-
  Pragmatic SOLID, DRY, KISS, and YAGNI design standards for the Diane NestJS
  Modular Monolith. Use when designing features, writing new classes or
  functions, refactoring existing code, or reviewing code quality.
---

# Pragmatic Design Standards (SOLID, DRY, KISS, YAGNI) — Diane

Apply software design principles pragmatically within Diane's **Modular Monolith + Vertical Slices + Ports & Adapters** architecture. Optimize for readability, low coupling, and easy change — never for ceremony or dogmatic rules.

## Core Principles Applied to Diane

| Principle | Do This in Diane | Avoid (Overengineering) |
| :--- | :--- | :--- |
| **SRP** (Single Responsibility) | 1 operation = 1 `*.use-case.ts`; thin `*.facade.ts` delegates only; Telegram commands/handlers only parse input, call facades, and format replies; SDK error mapping stays inside `infrastructure/gateways/`. | Splitting straightforward logic into tiny 5-line helpers just to satisfy an arbitrary line limit; creating god `*.service.ts` files. |
| **OCP** (Open/Closed) | Introduce Strategy maps, handler registries, or polymorphic adapters once **3+ variants/branches** emerge (e.g., error classifiers, LLM tool handlers, storage/LLM providers). | Creating abstract factories or class hierarchies "just in case" when there is only 1 implementation. |
| **LSP** (Liskov Substitution) | Every port adapter (`Prisma*Repository`, `*Gateway`) honors the exact contract of its `abstract class` port and translates external SDK failures into `DomainError` subclasses. | Throwing `NotImplementedError` from half of a port's methods or leaking raw SDK/Prisma exceptions. |
| **ISP** (Interface Segregation) | Keep ports narrow and focused on consumer needs (e.g., `LlmToolChatPort` exposes only tool-chat capability, not Gemini config CRUD). Split ports if read/write or sub-contexts diverge. | Fat 15-method repository or gateway ports forced onto unrelated use cases. |
| **DIP** (Dependency Inversion) | Depend on `abstract class` ports in `domain/ports/` or `src/shared/ports/`; bind `{ provide: Port, useClass: Adapter }` in `*.module.ts`. | Instantiating SDK clients or `PrismaService` directly inside `application/` or `domain/`. |
| **KISS** | Prefer flat control flow, early returns, explicit types, and composition over inheritance. Use plain TypeScript primitives/union literals (`string`, `Date`, `"PENDING" \| "SENT"`) unless a type carries real invariants. | Mandatory Value Object wrappers (`UserId`, `ChatId`) for plain strings without behavior; deep inheritance chains; arbitrary limits like `<= 2` constructor fields. |
| **YAGNI** | Build only what the current requirement needs. Create optional layer folders (`errors/`, `events/`, `helpers/`, `utils/`) only when code actually belongs there. | Speculative generics, unused extension points, or config flags nobody asked for. |
| **DRY (Rule of Three)** | Extract shared code when logic has the **same business reason to change** and appears **>= 2 times across modules** (promote to `src/shared/`) or **>= 3 times inside one module**. | Coupling unrelated domains via a boolean-flag-heavy helper just because two functions look superficially similar. |

## Mechanical Smell Triggers

Treat these as signals to stop and simplify:
- **Biome `noExcessiveCognitiveComplexity` error** (complexity > 15): flatten nesting with early returns or extract a cohesive helper.
- **Growing `if/else` or `switch` chain (>= 3 branches)**: evaluate a lookup table or Strategy map.
- **Long parameter list (> 3 positional args)**: pass a typed options/DTO object.
- **Feature Envy / Boundary Leak**: Telegram formatting text inside `src/modules/` or domain rules inside `src/interfaces/telegram/` — move the responsibility to its owning layer.
- **Constructor bloat in a Use Case (> 5 dependencies)**: the use case is likely orchestrating two separate responsibilities; split into focused use cases or extract a pure helper.

## Testing Alignment

Do **not** follow blanket TDD for trivial glue code. Follow the project's risk-based testing policy in the `testing-policy` skill (test high-risk invariants, state machines, dates/timezones, error mapping, and bug regressions; skip trivial pass-through code).
