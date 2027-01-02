import { TelegramBotCommandDefinition } from "../types";

export const TELEGRAM_BOT_COMMANDS: readonly TelegramBotCommandDefinition[] = [
	{
		command: "start",
		menuDescription: "Регистрация и список команд",
		helpDescription: "регистрация и справка по командам",
	},
	{
		command: "me",
		menuDescription: "Профиль и статус интеграций",
		helpDescription: "профиль, часовой пояс и статус S3 / Gemini",
	},
	{
		command: "timezone",
		args: "[IANA]",
		menuDescription: "Показать или изменить часовой пояс",
		helpDescription: "показать или изменить часовой пояс (например, Europe/Moscow)",
	},
	{
		command: "reminders",
		args: "[retry]",
		menuDescription: "Напоминания и повтор неудачных",
		helpDescription: "активные и неудачные напоминания (с retry — повторить неудачные)",
	},
	{
		command: "gemini_connect",
		args: "<api_key> [proxy_url]",
		menuDescription: "Подключить Gemini API ключ",
		helpDescription: "подключить Gemini API (опционально с адресом прокси)",
	},
	{
		command: "gemini_proxy",
		args: "[url|on|off|clear]",
		menuDescription: "Настроить и переключить прокси Gemini",
		helpDescription: "статус, адрес или переключение прокси для Gemini",
	},
	{
		command: "gemini_check",
		menuDescription: "Проверить валидность ключа Gemini",
		helpDescription: "проверить валидность API-ключа и соединения с Gemini",
	},
	{
		command: "s3_connect",
		args: "[endpoint region accessKeyId secretAccessKey bucket]",
		menuDescription: "Подключить S3 хранилище",
		helpDescription: "подключить S3 (без аргументов — пошагово, или в 5 аргументов)",
	},
	{
		command: "file_list",
		args: "[prefix]",
		menuDescription: "Список до 10 объектов в S3 бакете",
		helpDescription: "вывести до 10 объектов из S3 (опционально с фильтром prefix)",
	},
];
