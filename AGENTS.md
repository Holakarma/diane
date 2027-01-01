---
description: Строгие правила архитектуры, декомпозиции модулей, общего пакета common и единого стиля генерации кода для проекта Diane.
---

# Инструкции для AI-агентов (Diane)

Этот документ задаёт **обязательные** правила генерации и рефакторинга кода в проекте. Любой новый код и изменения существующего кода должны строго соответствовать описанной архитектуре и паттернам, чтобы кодовая база оставалась единообразной.

## 1. Стек проекта

- **Runtime / Language:** Node.js, TypeScript (`strict: true`, path alias `@/* -> ./src/*`)
- **Framework:** NestJS (`@nestjs/core`, `@nestjs/config`, `@nestjs/schedule`)
- **Telegram:** `nestjs-telegraf` + `telegraf`
- **Database:** Prisma 7 + PostgreSQL (`@prisma/adapter-pg`), сгенерированный клиент в `generated/prisma/client`
- **AI / Integrations:** `@google/genai`, `@aws-sdk/client-s3`
- **Formatter / Linter:** Biome (`biome.json`)

---

## 2. Стандартная архитектура модулей (`src/<module>/`)

Каждый фича-модуль обязан придерживаться единой структуры слоёв. **Запрещено** сваливать константы, типы, промпты, форматирование и утилиты в один файл сервиса (`*.service.ts`).

### Обязательная раскладка внутри фича-модуля

```text
src/<feature>/
├── constants/          # Доменные константы (лимиты, дефолты, cron, описания tools и т. д.)
│   ├── <name>.ts
│   └── index.ts
├── types/              # Интерфейсы, типы, входные/выходные контракты модуля
│   ├── <name>.ts
│   └── index.ts
├── utils/              # Чистые доменные функции (валидация, расчёты, парсинг без DI/БД/IO)
│   ├── <name>.ts
│   └── index.ts
├── helpers/            # Прикладные хелперы модуля (форматирование, сборка промптов, мапперы)
│   ├── <name>.ts
│   └── index.ts
├── <feature>.service.ts
└── <feature>.module.ts
```

### Правила декомпозиции
1. **Сервисы (`*.service.ts`)** содержат только бизнес-логику, работу с БД/внешними SDK и координацию зависимостей. Если у модуля несколько самостоятельных ролей (например, CRUD + LLM-ассистент), разбивай их на отдельные сервисы (`reminder.service.ts`, `reminder-assistant.service.ts`).
2. **Константы (`constants/`)**: все конфигурационные значения, дефолты, имена/схемы инструментов LLM, cron-выражения, лимиты выносятся в `constants/`. Запрещены «магические» числа и строки внутри сервисов.
3. **Типы (`types/`)**: все интерфейсы и типы, описывающие контракты сервисов, DTO, структуры ответов и аргументов, выносятся в `types/`.
4. **Утилиты (`utils/`)**: чистые детерминированные функции без побочных эффектов, не зависящие от NestJS DI, Prisma или Telegram `Context`.
5. **Хелперы (`helpers/`)**: прикладные функции сборки/форматирования текста, промптов, сообщений, списков и преобразования доменных сущностей.
6. **Не создавай пустые директории заранее (YAGNI):** подпапка (`constants/`, `types/`, `utils/`, `helpers/`) создаётся тогда, когда в модуле появляется соответствующий код. Как только такой код появляется — он **обязательно** кладётся в свою подпапку, а не в файл сервиса.

### Модульно-специфичные слои

Помимо стандартных слоёв (`constants/`, `types/`, `utils/`, `helpers/`), модуль может и должен иметь собственные тематические подпапки, отражающие его ответственность.

Пример эталонной структуры модуля `src/telegram/`:

```text
src/telegram/
├── commands/           # @Update()-классы для явных slash-команд (/start, /me, /reminders, ...)
│   └── index.ts
├── handlers/           # @Update()-обработчики событий (@On("text") и т. п.)
│   └── index.ts
├── wizards/            # Многошаговые Telegraf-сцены (@Wizard)
│   └── index.ts
├── schedulers/         # Фоновые задачи (@Cron / @Interval), которым нужен @InjectBot()
│   └── index.ts
├── guards/             # NestJS Guards (AuthGuard и т. д.)
│   └── index.ts
├── decorators/         # Кастомные декораторы (@Auth, @CurrentUser)
│   └── index.ts
├── types/              # Типы контекстов и сообщений Telegram
│   └── index.ts
└── telegram.module.ts
```

По аналогии в других модулях при необходимости допускаются специфичные слои (`repositories/`, `providers/`, `strategies/`, `dto/` и др.) — с обязательным соблюдением общих правил именования и barrel-экспортов.

---

## 3. Общий пакет `src/common/`

Весь переиспользуемый, доменно-независимый или используемый в двух и более модулях код **обязательно** выносится в `src/common/`.

### Архитектура `src/common/`

Пакет `common` строго сохраняет ту же архитектуру, что и фича-модули:

```text
src/common/
├── constants/          # Общие константы (например, DEFAULT_TIMEZONE)
│   └── index.ts
├── utils/              # Общие чистые утилиты (дата/время, часовые пояса, строки и т. д.)
│   └── index.ts
├── helpers/            # Общие прикладные хелперы (getCommandArgs, форматирование списков и т. д.)
│   └── index.ts
├── types/              # Общие типы и интерфейсы (создаётся при необходимости)
│   └── index.ts
└── index.ts            # Единая точка реэкспорта всех подпапок common
```

### Правила работы с `common`
1. **Критерий выноса в `common`:**
   - Низкоуровневая утилита не зависит от конкретного домена (работа с датами, IANA-часовыми поясами, парсинг аргументов, форматирование байтов/списков) -> `src/common/`.
   - Константа, тип, хелпер или утилита нужны более чем в одном модуле (например, `timezone` в `user`, `reminder` и `telegram`) -> `src/common/`.
   - Доменно-специфичная логика (например, `REMINDER_TOOLS`, `buildReminderSystemInstruction`, `resolveRemindAtUtc` с дефолтным временем напоминания) остаётся в своём модуле (`src/reminder/`), но строится **поверх** базовых утилит из `@/common`.
2. **Единый импорт:** снаружи всё из `common` импортируется строго через `@/common`:
   ```ts
   // Правильно
   import { getCommandArgs, isValidTimeZone, normalizeTimeZone } from "@/common";

   // Запрещено
   import { isValidTimeZone } from "../../common/utils/timezone";
   ```
3. **Запрет на дублирование:** перед написанием новой утилиты или хелпера сначала проверь `src/common/` — не дублируй уже существующую функциональность.

---

## 4. Строгие правила стиля, именования и импортов

### Именование файлов
- **NestJS-классы и инфраструктурные файлы** — `kebab-case.<role>.ts`:
  - `*.module.ts`, `*.service.ts`, `*.guard.ts`, `*.decorator.ts`, `*.wizard.ts`, `*.handler.ts`, `*.scheduler.ts`
  - Примеры: `reminder-assistant.service.ts`, `s3-connect.wizard.ts`, `chat-message.handler.ts`, `current-user.decorator.ts`.
- **Файлы внутри `constants/`, `types/`, `utils/`, `helpers/`, `commands/`** — `camelCase.ts`:
  - Примеры: `dateTime.ts`, `formatFileList.ts`, `formatReminder.ts`, `getCommandArgs.ts`, `resolveRemindAtUtc.ts`, `buildReminderSystemInstruction.ts`, `geminiConnect.ts`.

### Barrel-экспорты (`index.ts`)
- **Каждая** подпапка (`constants/`, `types/`, `utils/`, `helpers/`, `commands/`, `handlers/`, `wizards/`, `schedulers/`, `guards/`, `decorators/`) **обязана** содержать `index.ts` с реэкспортом (`export * from "./..."`).
- Импорты из подпапок выполняются через папку (barrel), а не через конкретный внутренний файл:
  ```ts
  // Правильно
  import { REMINDER_TOOLS } from "./constants";
  import { GeminiFunctionTool } from "@/gemini/types";
  import { ChatMessageHandler } from "./handlers";

  // Запрещено
  import { REMINDER_TOOLS } from "./constants/tools";
  import { ChatMessageHandler } from "./handlers/chat-message.handler";
  ```

### Стиль функций и типов
- В `utils/` и `helpers/` используй именованные экспортируемые стрелочные функции (`export const myHelper = (...): ReturnType => { ... };`) с явной типизацией параметров и возвращаемого значения.
- Избегай `any`. Используй строгие интерфейсы, `unknown` + type guards и ранние возвраты (early return) вместо глубокой вложенности `if/else`.
- Импорты между модулями пиши через `@/...` (`@/prisma/prisma.service`, `@/gemini/gemini.service`, `@/reminder/constants`), внутри одного модуля — через относительные пути (`./constants`, `../types`).
- Типы Prisma импортируй из `generated/prisma/client`.

### Зависимости между модулями
- **Строго запрещены циклические зависимости** между NestJS-модулями.
- `PrismaModule` помечен `@Global()` — не дублируй `PrismaService` в `providers` других модулей.
- Доменные модули (`user`, `s3`, `gemini`, `reminder`) **не должны** импортировать `TelegramModule` или зависеть от `telegraf`. Всё, что отправляет сообщения через `@InjectBot()` или обрабатывает `Context`, располагается в `src/telegram/`.

### Правила для `src/telegram/`
- Все команды и обработчики, требующие зарегистрированного пользователя, используют `@Auth()` и `@CurrentUser() user: User`.
- Универсальные обработчики (`@On("text")`, например `ChatMessageHandler`) регистрируются **последними** в `providers` модуля `TelegramModule` и обязаны пропускать команды (`text.startsWith("/")`) и сообщения внутри активных wizard-сцен.

### Форматирование (Biome)
- Форматирование и линтинг управляются строго файлом `biome.json` (отступы — табы, двойные кавычки, `;`, `trailingCommas: "all"`, ширина строки 100, автосортировка импортов).
- Не отключай правила Biome без веской причины.

---

## 5. База данных (Prisma)

- Любое изменение `prisma/schema.prisma` требует создания миграции и перегенерации клиента:
  - `npx prisma migrate dev --name <migration_name>`
  - `npx prisma generate`
- Используй `@map("snake_case")` для колонок и `@@map("snake_case")` для таблиц, добавляй индексы (`@@index`) для полей фильтрации и сортировки в фоновых задачах.

---

## 6. Обязательный чеклист перед завершением задачи

Перед тем как считать задачу выполненной, агент обязан проверить:
1. Код разложен по слоям модуля (`constants/`, `types/`, `utils/`, `helpers/` и модульно-специфичные папки); в сервисах нет вынесенных не по месту констант, типов и утилит.
2. Общий и переиспользуемый код вынесен в `src/common/` с соблюдением его структуры и реэкспортирован через `src/common/index.ts`.
3. Во всех созданных подпапках есть `index.ts`, все импорты идут через barrel-файлы и алиас `@/...`.
4. Нет циклических зависимостей, мёртвого кода и брошенных файлов.
5. Выполнены и прошли без ошибок команды:
   - `npm run check` (Biome lint + format)
   - `npm run build` (`nest build` / строгая проверка TypeScript)
