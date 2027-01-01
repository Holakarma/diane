---
description: Строгие правила масштабируемой архитектуры (Modular Monolith + Vertical Slices + Ports & Adapters + Events), границ модулей и единого стиля кода для проекта Diane.
---

# Инструкции для AI-агентов (Diane)

Этот документ задаёт **обязательные** правила генерации и рефакторинга кода в проекте. Любой новый код и изменения существующего кода должны строго соответствовать описанной архитектуре, чтобы поддерживать **low coupling** между модулями и **high cohesion** внутри них.

## 1. Стек проекта

- **Runtime / Language:** Node.js, TypeScript (`strict: true`, path alias `@/* -> ./src/*`)
- **Framework:** NestJS (`@nestjs/core`, `@nestjs/config`, `@nestjs/schedule`, `@nestjs/event-emitter`)
- **Telegram:** `nestjs-telegraf` + `telegraf`
- **Database:** Prisma 7 + PostgreSQL (`@prisma/adapter-pg`), сгенерированный клиент в `generated/prisma/client`
- **AI / Integrations:** `@google/genai`, `@aws-sdk/client-s3`
- **Formatter / Linter:** Biome (`biome.json`)

---

## 2. Макро-архитектура проекта (`src/`)

Проект построен как **Pragmatic Modular Monolith** с разделением на 4 корневых слоя:

```text
src/
├── modules/                 # Независимые бизнес-модули (Bounded Contexts: user, s3, gemini, reminder, ...)
├── interfaces/              # Входные транспортные адаптеры (telegram и др.)
│   └── telegram/            # Единый транспортный слой, сгруппированный по фича-подмодулям
├── infrastructure/          # Общая техническая инфраструктура (PrismaModule, общие клиенты)
│   └── database/prisma/
├── shared/                  # Узкое общее ядро (доменно-независимые утилиты, DomainError, общие порты)
├── app.module.ts            # Composition Root
└── main.ts
```

### Жёсткие правила границ модулей (Low Coupling)
1. **Единственная точка входа (Public API):** каждый бизнес-модуль в `src/modules/<feature>/` обязан иметь корневой `index.ts`. Внешний код может импортировать из модуля **только** через `@/modules/<feature>` (`<Feature>Module`, `<Feature>Facade`, доменные сущности, DTO, ошибки, события и публичные хелперы). **Запрещены** глубокие импорты во внутренние файлы чужого модуля (`@/modules/gemini/infrastructure/...`, `@/modules/reminder/application/...`).
2. **Владение данными (Data Ownership):** модуль работает только со своими таблицами БД через собственный `Repository`. Прямой доступ к `PrismaService` разрешён **только** внутри `infrastructure/persistence/*.repository.ts`.
3. **Изоляция Prisma и внешних SDK:** типы из `generated/prisma/client`, `@google/genai`, `@aws-sdk/*` **запрещено** протаскивать в `domain/`, `application/` и `interfaces/`. Модули оперируют собственными доменными моделями (`*.entity.ts`) и портами (`abstract class`).
4. **Инверсия зависимостей на границах (DIP):**
   - Между модулями и внешними системами используются абстрактные порты (`abstract class`, например `UserRepository`, `GeminiLlmGateway`, `S3StorageGateway`, `LlmToolChatPort`).
   - В NestJS порты связываются через `{ provide: SomePort, useClass: ConcreteAdapter }` в `*.module.ts`.
   - Кросс-модульные контракты (как `LlmToolChatPort`) размещаются в `src/shared/ports/`.
5. **Событийная развязка (Event-Driven):** асинхронное взаимодействие между доменами и транспортом (например, доставка напоминаний `reminder` ↔ `telegram`) реализуется через `@nestjs/event-emitter` и типизированные события (`REMINDER_EVENTS`, `ReminderDueEvent`, `ReminderDeliveredEvent`, `ReminderDeliveryFailedEvent`). Доменные модули **никогда** не импортируют `TelegramModule` и `telegraf`.
6. **Строго запрещены циклические зависимости** между модулями и файлами.

---

## 3. Микро-архитектура бизнес-модуля (`src/modules/<feature>/`)

Внутри каждого модуля функциональность разделена на слои и независимые **Use Cases** (1 операция = 1 `@Injectable()` класс = 1 файл):

```text
src/modules/<feature>/
├── domain/                       # Чистый домен (0 импортов NestJS, Prisma, SDK, Telegraf!)
│   ├── entities/                 # Доменные сущности (*.entity.ts)
│   ├── errors/                   # Типизированные доменные ошибки (наследники DomainError)
│   ├── events/                   # Контракты доменных событий (*.event.ts)
│   ├── ports/                    # Абстрактные порты: репозитории и шлюзы (*.repository.ts, *.gateway.ts)
│   └── index.ts
├── application/                  # Независимые сценарии использования (Vertical Slices)
│   ├── commands/                 # Операции изменения состояния (*.use-case.ts)
│   ├── queries/                  # Операции чтения (*.use-case.ts)
│   ├── actions/                  # Сценарии оркестрации / работы с внешними шлюзами (*.use-case.ts)
│   ├── dto/                      # Входные/выходные контракты сценариев (*.dto.ts)
│   └── index.ts
├── infrastructure/               # Реализации портов и инфраструктурные адаптеры
│   ├── persistence/              # Prisma-репозитории (prisma-*.repository.ts)
│   ├── gateways/                 # Адаптеры внешних SDK (*-gateway.ts, *-adapter.ts)
│   ├── listeners/                # @OnEvent()-обработчики домена (*.listener.ts)
│   ├── schedulers/               # @Cron()-планировщики домена (*.scheduler.ts)
│   └── index.ts
├── constants/                    # Доменные константы (модели, лимиты, cron, tools)
├── utils/                        # Чистые функции модуля без DI и побочных эффектов
├── helpers/                      # Прикладные хелперы модуля (форматирование, сборка промптов)
├── <feature>.facade.ts           # Тонкий публичный фасад модуля (делегирует в Use Cases)
├── <feature>.module.ts           # Сборка DI (Ports -> Adapters, Use Cases, Facade)
└── index.ts                      # Явный Public API модуля
```

### Правила декомпозиции внутри модуля
1. **Правило зависимостей (Dependency Rule):** `application/` → `domain/` ← `infrastructure/`. Слой `domain/` не зависит ни от `application/`, ни от `infrastructure/`, ни от фреймворков.
2. **Независимость Use Cases:** команды, запросы и действия в `application/` изолированы друг от друга — изменение одной операции не затрагивает соседние. Запрещены «толстые» `*.service.ts`, совмещающие БД, валидацию и внешние SDK.
3. **Маппинг ошибок на границе инфраструктуры:** инфраструктурные шлюзы (`infrastructure/gateways/`) сами переводят ошибки внешних SDK в типизированные доменные ошибки (например, `GeminiLocationUnsupportedError`), чтобы транспортный слой проверял их через `instanceof`, а не парсил строки SDK.
4. **YAGNI для подпапок:** подпапка (`errors/`, `events/`, `helpers/`, `utils/`, `schedulers/`, `listeners/` и т. д.) создаётся только тогда, когда в модуле появляется соответствующий код. Как только код появляется — он **обязательно** кладётся в свой слой.

---

## 4. Транспортный слой Telegram (`src/interfaces/telegram/`)

Telegram организован как **единый транспортный слой** с группировкой по независимым фича-подмодулям:

```text
src/interfaces/telegram/
├── shared/                       # Общие элементы Telegram (TelegramSharedModule)
│   ├── decorators/               # @Auth, @CurrentUser
│   ├── guards/                   # AuthGuard (работает через UserFacade)
│   ├── helpers/                  # getCommandArgs, formatGeminiLocationError
│   ├── types/                    # TextMessageContext, SessionWithScenes, GeminiProxyState
│   ├── telegram-shared.module.ts
│   └── index.ts
├── features/
│   ├── user/                     # TelegramUserModule (/start, /me, /timezone)
│   ├── s3/                       # TelegramS3Module (/s3_connect, /file_list, S3ConnectWizard)
│   ├── gemini/                   # TelegramGeminiModule (/gemini_connect, /gemini_proxy, /ask)
│   └── reminder/                 # TelegramReminderModule (/reminders, ReminderDueListener, ChatMessageHandler)
├── telegram.module.ts            # Подключает TelegrafModule + все фича-подмодули
└── index.ts
```

### Правила для `src/interfaces/telegram/`
- Каждый фича-подмодуль импортирует `TelegramSharedModule` и нужные ему бизнес-модули (`@/modules/...`), обращаясь строго через их Public API (`*Facade`, доменные сущности, ошибки, события).
- Все команды и обработчики, требующие зарегистрированного пользователя, используют `@Auth()` и `@CurrentUser() user: UserEntity`.
- Подмодуль с универсальным обработчиком `@On("text")` (`TelegramReminderModule` с `ChatMessageHandler`) обязан регистрироваться **последним** в `imports` модуля `TelegramModule`, а сам `ChatMessageHandler` — **последним** в `providers` своего подмодуля; он обязан пропускать команды (`text.startsWith("/")`) и сообщения внутри активных wizard-сцен.

---

## 5. Общее ядро `src/shared/`

Весь переиспользуемый, доменно-независимый код выносится в `src/shared/`:

```text
src/shared/
├── constants/          # Общие константы (DEFAULT_TIMEZONE)
├── errors/             # Базовые классы ошибок (DomainError)
├── helpers/            # Общие прикладные хелперы (formatBytes)
├── ports/              # Кросс-модульные абстрактные порты (LlmToolChatPort)
├── types/              # Общие типы и интерфейсы
├── utils/              # Общие чистые утилиты (dateTime, timezone, url)
└── index.ts            # Единая точка реэкспорта
```

### Правила работы с `shared`
1. `src/shared/` **не имеет права** импортировать ничего из `src/modules/`, `src/interfaces/`, `src/infrastructure/` и `generated/prisma/client`.
2. Снаружи всё из `shared` импортируется строго через `@/shared`.
3. Перед написанием новой утилиты проверь `src/shared/` — не дублируй существующую функциональность.

---

## 6. Строгие правила стиля, именования и импортов

### Именование файлов
- **Классы, порты, сущности, ошибки, события, модули, команды и адаптеры** — `kebab-case.<role>.ts`:
  - `*.module.ts`, `*.facade.ts`, `*.use-case.ts`, `*.repository.ts`, `*.gateway.ts`, `*.adapter.ts`, `*.entity.ts`, `*.dto.ts`, `*.error.ts`, `*.event.ts`, `*.command.ts`, `*.handler.ts`, `*.listener.ts`, `*.scheduler.ts`, `*.wizard.ts`, `*.guard.ts`, `*.decorator.ts`
  - Примеры: `prisma-user.repository.ts`, `connect-s3.use-case.ts`, `google-genai.gateway.ts`, `reminder-due.event.ts`, `gemini-proxy.command.ts`.
- **Чистые функции, константы и хелперы в `constants/`, `utils/`, `helpers/`, `types/`** — `camelCase.ts`:
  - Примеры: `dateTime.ts`, `formatFile.ts`, `formatReminder.ts`, `getCommandArgs.ts`, `resolveRemindAtUtc.ts`, `validateS3Config.ts`.

- **Тесты** — папка `tests/` рядом с тестируемым файлом, имя `<название_файла>.test.ts` (без `index.ts` внутри `tests/`):
  - Примеры: `commands/tests/create-reminder.use-case.test.ts`, `utils/tests/retryPolicy.test.ts`, `listeners/tests/reminder-due.listener.test.ts`.

### Barrel-экспорты (`index.ts`)
- **Каждая** рабочая подпапка (кроме `tests/`) и каждый модуль обязаны содержать `index.ts`.
- Межмодульные импорты идут строго через алиас и корень модуля:
  ```ts
  // Правильно
  import { GeminiFacade, GeminiLocationUnsupportedError } from "@/modules/gemini";
  import { LlmToolChatPort, normalizeHttpBaseUrl } from "@/shared";
  import { PrismaService } from "@/infrastructure";

  // Запрещено
  import { PrismaGeminiConfigRepository } from "@/modules/gemini/infrastructure/persistence/prisma-gemini-config.repository";
  import { normalizeHttpBaseUrl } from "../../../shared/utils/url";
  ```
- Внутри одного модуля импорты идут через относительные пути и barrel-файлы (`../domain`, `../constants`, `./commands`).

### Стиль кода и Biome
- В `utils/` и `helpers/` используй именованные экспортируемые стрелочные функции (`export const myHelper = (...): ReturnType => { ... };`) с явной типизацией параметров и возвращаемого значения.
- Избегай `any`. Используй строгие интерфейсы, `unknown` + type guards и ранние возвраты (early return).
- Форматирование и линтинг управляются строго `biome.json` (табы, двойные кавычки, `;`, `trailingCommas: "all"`, ширина строки 100).
- `PrismaModule` помечен `@Global()` в `src/infrastructure/` — не дублируй `PrismaService` в `providers` других модулей.

---

## 7. База данных (Prisma)

- Любое изменение `prisma/schema.prisma` требует создания миграции и перегенерации клиента:
  - `npx prisma migrate dev --name <migration_name>`
  - `npx prisma generate`
- Используй `@map("snake_case")` для колонок и `@@map("snake_case")` для таблиц, добавляй индексы (`@@index`) для полей фильтрации и сортировки в фоновых задачах.

---

## 8. Обязательный чеклист перед завершением задачи

Перед тем как считать задачу выполненной, агент обязан проверить:
1. Код разложен по слоям архитектуры (`domain/`, `application/`, `infrastructure/`, `interfaces/telegram/features/`, `shared/`); нет «толстых» сервисов и нет протечки Prisma/SDK в `domain/`, `application/` и `interfaces/`.
2. Все межмодульные импорты идут строго через Public API (`@/modules/<name>`, `@/shared`, `@/infrastructure`).
3. Во всех созданных подпапках и модулях есть `index.ts`.
4. Нет циклических зависимостей, мёртвого кода и брошенных файлов.
5. Выполнены и прошли без ошибок команды:
   - `npm run check` (Biome lint + format)
   - `npm run build` (`nest build` / строгая проверка TypeScript)
   - `npm test` (юнит-тесты)
