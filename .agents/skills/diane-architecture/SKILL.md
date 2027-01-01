---
name: diane-architecture
description: >-
  Detailed architectural blueprint, layer conventions, file naming rules, and
  scaffolding templates for the Diane NestJS Modular Monolith and Telegram
  transport layer. Use when creating a new module, use case, port, gateway,
  Telegram command, or refactoring module boundaries.
---

# Diane Architecture Reference

Use this skill whenever adding or refactoring modules, layers, or Telegram features. For ready-to-copy templates, read [references/module-templates.md](./references/module-templates.md).

## 1. Root Layers (`src/`)

```text
src/
├── modules/<feature>/       # Bounded Contexts (user, s3, gemini, reminder, ...)
├── interfaces/telegram/     # Transport layer grouped by feature submodules
├── infrastructure/          # Shared technical infra (@Global PrismaModule)
├── shared/                  # Domain-independent kernel (utils, errors, ports, helpers)
├── app.module.ts            # Composition Root
└── main.ts
```

## 2. Business Module Layout (`src/modules/<feature>/`)

Create optional subdirectories (`errors/`, `events/`, `helpers/`, `utils/`, `schedulers/`, `listeners/`) **only** when code for them exists (YAGNI).

```text
src/modules/<feature>/
├── domain/                       # ZERO NestJS, Prisma, SDK, or Telegraf imports
│   ├── entities/                 # *.entity.ts
│   ├── errors/                   # *.error.ts (extends DomainError)
│   ├── events/                   # *.event.ts
│   ├── ports/                    # *.repository.ts, *.gateway.ts (abstract class)
│   └── index.ts
├── application/                  # 1 operation = 1 @Injectable() Use Case
│   ├── commands/                 # State mutations (*.use-case.ts)
│   ├── queries/                  # Reads (*.use-case.ts)
│   ├── actions/                  # Multi-step orchestration / external gateways (*.use-case.ts)
│   ├── dto/                      # *.dto.ts
│   └── index.ts
├── infrastructure/               # Concrete port adapters & framework triggers
│   ├── persistence/              # prisma-*.repository.ts (ONLY place allowed to use PrismaService)
│   ├── gateways/                 # *-gateway.ts / *-adapter.ts (maps SDK errors -> DomainError)
│   ├── listeners/                # *.listener.ts (@OnEvent)
│   ├── schedulers/               # *.scheduler.ts (@Cron)
│   └── index.ts
├── constants/                    # kebab-case.ts
├── utils/                        # Pure module computations (kebab-case.ts, no DI/IO)
├── helpers/                      # Applied module helpers, e.g. prompt builders (kebab-case.ts)
├── <feature>.facade.ts           # Thin public facade delegating to Use Cases
├── <feature>.module.ts           # DI wiring: Port -> Adapter, Use Cases, Facade
└── index.ts                      # Sole Public API of the module
```

### `utils/` vs `helpers/` Distinction
- **`utils/`**: pure deterministic computations and validations (time math, retry backoff, URL normalization, error predicates).
- **`helpers/`**: applied formatting, prompt/instruction builders, or presentation assembly.
- **Rule**: Telegram-specific user copy (commands like `/reminders retry`, bot menus, emoji messages) belongs in `src/interfaces/telegram/`, **not** in `src/modules/`.

## 3. Telegram Transport Layer (`src/interfaces/telegram/`)

- Each feature submodule (`features/<name>/`) imports `TelegramSharedModule` and business modules strictly through `@/modules/<feature>`.
- Commands/handlers requiring an authenticated user MUST use `@Auth()` and `@CurrentUser() user: UserEntity`.
- **Ordering invariant (checked automatically by `npm run check:structure`):**
  - `TelegramReminderModule` MUST be the **last** item in `TelegramModule` `imports`.
  - `ChatMessageHandler` MUST be the **last** item in `TelegramReminderModule` `providers`, and must skip commands (`text.startsWith("/")`) and active wizard scenes.

## 4. File Naming & Barrel (`index.ts`) Conventions

- **Strict `kebab-case` only (`camelCase` is forbidden for all file and directory names in `src/`):**
  - **Classes / NestJS artifacts / ports / entities / DTOs / errors / events**: `kebab-case.<role>.ts`
    - Roles: `module`, `facade`, `use-case`, `repository`, `gateway`, `adapter`, `entity`, `dto`, `error`, `event`, `command`, `handler`, `listener`, `scheduler`, `wizard`, `guard`, `decorator`, `registrar`.
  - **Functions / constants / helpers / types** in `constants/`, `utils/`, `helpers/`, `types/`: `kebab-case.ts`, using named exported arrow functions with explicit parameter and return types:
    ```ts
    export const myHelper = (input: string): string => { ... };
    ```
  - **Tests**: `tests/<kebab-case>.test.ts` (matching the file under test).
- **Barrels (`index.ts`)**: required in every working subdirectory under `src/` **except**:
  - `tests/` folders
  - Pure container folders: `src/modules`, `src/interfaces`, `src/infrastructure/database`, `src/interfaces/telegram/features`.
- **Imports**:
  - Cross-module / shared / infra: strictly `@/modules/<feature>`, `@/shared`, `@/infrastructure`.
  - Intra-module: relative paths via local barrels (`../domain`, `../constants`, `./commands`).

## 5. Prisma Rules

- After modifying `prisma/schema.prisma`, always run:
  - `npx prisma migrate dev --name <migration_name>`
  - `npx prisma generate`
- Use `@map("snake_case")` for columns, `@@map("snake_case")` for tables, and `@@index` for fields queried/sorted by background schedulers.
- `PrismaModule` is `@Global()`; never re-register `PrismaService` in feature module `providers`.

## 6. Automated Enforcement

Run `npm run check:arch` and `npm run check:structure` (or `npm run verify`) to verify all boundary, circular-dependency, barrel, naming, and Telegram-ordering invariants mechanically.
