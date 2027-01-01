---
description: Обязательные архитектурные инварианты, протокол анти-дублирования, прагматичный дизайн и правила тестирования проекта Diane.
---

# Инструкции для AI-агентов (Diane)

Этот файл задаёт **жёсткие инварианты** репозитория. Детальные шаблоны и процедуры вынесены в проектные скиллы (`.agents/skills/`):
- `diane-architecture` — раскладка слоёв, шаблоны модулей, Telegram и Prisma.
- `solid` — прагматичные SOLID / DRY / KISS / YAGNI для Diane (без оверинжиниринга).
- `reuse-discovery` — протокол проверки Node 22 / зависимостей / каталога до написания кода.
- `testing-policy` — Risk-Based Testing: матрица «что тестировать, а что нет».
- `pre-finish-review` — чеклист финального саморевью перед сдачей задачи.

---

## 1. Стек

- **Runtime / Language:** Node.js 22+, TypeScript (`strict: true`, alias `@/* -> ./src/*`)
- **Framework:** NestJS (`@nestjs/core`, `@nestjs/config`, `@nestjs/schedule`, `@nestjs/event-emitter`)
- **Telegram:** `nestjs-telegraf` + `telegraf`
- **Database:** Prisma 7 + PostgreSQL (`@prisma/adapter-pg`, клиент в `generated/prisma/client`)
- **AI / Integrations:** `@google/genai`, `@aws-sdk/client-s3`
- **Quality Gates:** Biome (`biome.json`), `dependency-cruiser`, `knip`, `jscpd`, `node:test`

---

## 2. Непреложные архитектурные инварианты (проверяются автоматически)

Проект — **Pragmatic Modular Monolith** (`src/modules/`, `src/interfaces/telegram/`, `src/infrastructure/`, `src/shared/`).

1. **Public API модулей:** внешний код импортирует бизнес-модуль **только** через `@/modules/<feature>`, ядро — через `@/shared`, общую инфраструктуру — через `@/infrastructure`. Глубокие импорты в чужие слои запрещены.
2. **Чистота `domain/`:** 0 импортов NestJS, Prisma, Telegraf, `@google/genai`, `@aws-sdk/*`, `application/`, `infrastructure/`.
3. **Изоляция Prisma и SDK:**
   - `PrismaService` и `generated/prisma/client` — **только** в `infrastructure/persistence/prisma-*.repository.ts` и `infrastructure/database/prisma/`.
   - `@google/genai` и `@aws-sdk/*` — **только** в `infrastructure/gateways/`. Внешние ошибки переводятся на границе шлюза в подклассы `DomainError`.
4. **Инверсия зависимостей (DIP) и Vertical Slices:**
   - 1 операция = 1 `@Injectable()` `*.use-case.ts` в `application/{commands,queries,actions}/`; запрещены «толстые» `*.service.ts` в `src/modules/`.
   - Зависимости на БД и внешние API описываются через `abstract class` в `domain/ports/` или `src/shared/ports/` и связываются в `*.module.ts`.
   - `<feature>.facade.ts` — тонкая делегация в Use Cases, без бизнес-логики.
5. **Событийная развязка и Telegram:**
   - `src/modules/` никогда не импортирует `src/interfaces/` и `telegraf`. Асинхронная связь — через `@nestjs/event-emitter`.
   - Команды/обработчики с авторизацией используют `@Auth()` и `@CurrentUser() user: UserEntity`.
   - `TelegramReminderModule` — **последний** в `imports` `TelegramModule`; `ChatMessageHandler` — **последний** в `providers` `TelegramReminderModule` (пропускает `/` и активные сцены).
6. **Изоляция `src/shared/` и отсутствие циклов:** `src/shared/` не импортирует `modules/`, `interfaces/`, `infrastructure/` и `generated/prisma`. Циклические зависимости запрещены.
7. **Структура, нейминг и баррели:**
   - Каждая рабочая подпапка `src/` имеет `index.ts`, **кроме** `tests/` (там `index.ts` запрещён) и контейнерных папок (`src/modules`, `src/interfaces`, `src/infrastructure/database`, `src/interfaces/telegram/features`).
   - **Только `kebab-case` для всех файлов и папок в `src/` (`camelCase` запрещён):** классы/порты/DTO/сущности — `kebab-case.<role>.ts`; `constants/`, `utils/`, `helpers/`, `types/` — `kebab-case.ts` (именованные экспортируемые стрелочные функции с явными типами); тесты — `kebab-case.test.ts`.
   - `PrismaModule` помечен `@Global()` — не дублируй `PrismaService` в `providers`. После правки `prisma/schema.prisma` обязательны `prisma migrate dev` и `prisma generate`.

---

## 3. Протокол Search-First (анти-дублирование)

Прежде чем создать новую утилиту, хелпер, парсер или установить npm-пакет:
1. Проверь **Node.js 22 stdlib** (`fetch`, `node:crypto` `randomUUID()`, `node:timers/promises`, `AbortSignal.timeout`, `URL`, `Intl.DateTimeFormat`).
2. Проверь **установленные зависимости** в `package.json`.
3. Прочитай **[docs/SHARED_CATALOG.md](docs/SHARED_CATALOG.md)** и проверь существующие `utils/` и `helpers/` модулей. При переиспользовании между `>= 2` модулями выноси общую функцию в `src/shared/`.
4. При изменении экспортов в `src/shared/`, `src/interfaces/telegram/shared/` или `*.facade.ts` обнови каталог командой `npm run catalog:generate`.

---

## 4. Прагматичный дизайн (SOLID, DRY, KISS, YAGNI)

- Следуй скиллу `solid`: SRP через Use Cases, ISP для портов, Strategy/lookup-мапы при `>= 3` ветках, ранние возвраты, композиция вместо наследования.
- **Без оверинжиниринга:** не оборачивай простые примитивы в Value Objects без инвариантов, не вводи абстракции до **Rule of Three**, не создавай пустые слои про запас.
- Избегай `any` (`noExplicitAny: error`) и высокой цикломатической сложности (`noExcessiveCognitiveComplexity <= 15`).

---

## 5. Политика тестирования (Risk-Based Testing)

Следуй скиллу `testing-policy` — покрывай юнит-тестами **только критичную функциональность**:
- **Тестируй (Tier 1):** state machines, ретраи/блокировки/конкурентность, таймзоны/даты/границы, доменные инварианты и лимиты, классификацию ошибок SDK, auth/безопасность и регрессии по багам.
- **НЕ тестируй (Tier 2):** тонкие фасады, тривиальные CRUD use cases без логики, DTO/entities/constants/modules/barrels, обёртки над stdlib и «тесты-зеркала моков».
- Юнит-тесты (`tests/*.test.ts`) соблюдают Public API модулей; межмодульные интеграционные сценарии размещаются в `test/integration/*.test.ts`. Предпочитай типизированные фейки вместо `as unknown as`.

---

## 6. Обязательная проверка перед завершением

Перед тем как считать задачу выполненной:
1. Сверь `git diff` по скиллу `pre-finish-review`.
2. Выполни единый конвейер верификации без ошибок:
   ```bash
   npm run verify
   ```
   *(Запускает `biome ci`, `dependency-cruiser`, `check-structure`, `check-catalog`, `knip`, `jscpd`, `typecheck` (`tsc`), `nest build` и `npm test`.)*
