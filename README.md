# Diane — Telegram Bot + Google Drive

Telegram-бот на NestJS для управления файлами на Google Drive с персональными ключами/токенами пользователей в БД.

## Команды бота

| Команда | Описание |
|---|---|
| `/start` | Регистрация и приветствие |
| `/me` | Просмотр профиля и статуса привязки токена Google Drive |
| `/set_token <токен>` | Привязка персонального OAuth токена (или отправка .json файла ключа сервисного аккаунта) |
| `/upload` | Загрузка файла на Google Drive пользователя |
| `/files` | Список файлов на Google Drive пользователя |

## Требования

- Node.js >= 20.19.0
- Telegram Bot Token (от @BotFather)
- Google Drive API (OAuth токен или Service Account JSON)

## Установка и запуск

1. Установите зависимости:

   ```bash
   npm install
   ```

2. Скопируйте `.env.example` в `.env` и укажите ваш `TELEGRAM_BOT_TOKEN`:

   ```bash
   cp .env.example .env
   ```

3. Выполните миграции БД:

   ```bash
   npx prisma migrate dev
   ```

4. Запустите бота в режиме разработки:

   ```bash
   npm run start:dev
   ```

5. В Telegram отправьте боту:
   - `/start` — регистрация
   - `/set_token <ваш_токен>` (или прикрепите .json файл)
   - `/upload` — отправьте документ для загрузки
   - `/files` — просмотр списка загруженных файлов

## Скрипты

| Скрипт | Описание |
|---|---|
| `npm run start:dev` | Запуск в dev-режиме с watch |
| `npm run build` | Сборка проекта |
| `npm run start:prod` | Запуск production-сборки |
| `npm run check` | Линтинг + форматирование (Biome) |
| `npm run prisma:studio` | Prisma Studio (GUI для БД) |
