import { GeminiConfigEntity, GeminiKeyStatus, GeminiKeyValidationResult } from "@/modules/gemini";
import { normalizeTimeZone } from "@/shared";
import { formatGeminiInvalidApiKeyError, formatGeminiLocationError } from "./format-gemini-error";

const GEMINI_STATUS_HEADLINES: Record<GeminiKeyStatus, string> = {
	VALID: "✅ Подключено и проверено",
	UNCHECKED: "⏳ Подключено (ключ ещё не проверялся — /gemini_check)",
	INVALID: "❌ Ключ недействителен (обновите через /gemini_connect)",
	LOCATION_UNSUPPORTED:
		"🌍 Подключено, но доступ заблокирован по региону (настройте /gemini_proxy)",
	ERROR: "⚠️ Подключено, но последняя проверка завершилась ошибкой (/gemini_check)",
};

const GEMINI_VALIDATION_LABELS: Record<GeminiKeyStatus, string> = {
	VALID: "✅ Валиден",
	UNCHECKED: "⏳ Не проверялся (/gemini_check)",
	INVALID: "❌ Недействителен",
	LOCATION_UNSUPPORTED: "🌍 Заблокирован по региону",
	ERROR: "⚠️ Ошибка проверки",
};

const formatCheckedAt = (date: Date, timezone: string): string => {
	const tz = normalizeTimeZone(timezone);
	const formattedDate = new Intl.DateTimeFormat("ru-RU", {
		timeZone: tz,
		day: "2-digit",
		month: "2-digit",
		year: "numeric",
	}).format(date);
	const formattedTime = new Intl.DateTimeFormat("ru-RU", {
		timeZone: tz,
		hour: "2-digit",
		minute: "2-digit",
		hourCycle: "h23",
	}).format(date);
	return `${formattedDate} в ${formattedTime}`;
};

export const formatGeminiKeyCheckSummary = (
	config: GeminiConfigEntity,
	timezone: string,
): string => {
	const base = GEMINI_VALIDATION_LABELS[config.validationStatus];
	const timestamp = config.validatedAt
		? ` (${formatCheckedAt(config.validatedAt, timezone)})`
		: "";
	const errorSuffix =
		config.validationError && config.validationStatus !== "VALID"
			? ` — ${config.validationError.slice(0, 120)}`
			: "";
	return `${base}${timestamp}${errorSuffix}`;
};

export const formatGeminiProfileStatus = (
	config: GeminiConfigEntity | null,
	timezone: string,
): string => {
	if (!config) {
		return "❌ Не подключено (используйте /gemini_connect <api_key> [proxy_url])";
	}

	const headline = GEMINI_STATUS_HEADLINES[config.validationStatus];
	const checkSummary = formatGeminiKeyCheckSummary(config, timezone);
	const proxyStatus = config.proxyEnabled ? "✅ Включён" : "⏸ Выключен";
	const proxyUrl = config.proxyUrl ?? "не задан (настройка: /gemini_proxy <url>)";

	return `${headline}\n• Проверка ключа: ${checkSummary}\n• Прокси: ${proxyStatus}\n• Адрес прокси: ${proxyUrl}`;
};

export const formatGeminiValidationOutcome = (
	config: GeminiConfigEntity,
	validation: GeminiKeyValidationResult,
): string => {
	if (validation.status === "VALID") {
		const via =
			config.proxyEnabled && config.proxyUrl
				? `через прокси (${config.proxyUrl})`
				: "напрямую";
		return `✅ Проверка ключа прошла успешно (модель: ${validation.model}, соединение: ${via}).`;
	}

	if (validation.status === "INVALID") {
		return formatGeminiInvalidApiKeyError(validation.error);
	}

	if (validation.status === "LOCATION_UNSUPPORTED") {
		return formatGeminiLocationError(config);
	}

	const reason = validation.error ?? "неизвестная ошибка.";
	return `⚠️ Не удалось проверить ключ Gemini (модель: ${validation.model}): ${reason}\nПовторите позже командой /gemini_check.`;
};
