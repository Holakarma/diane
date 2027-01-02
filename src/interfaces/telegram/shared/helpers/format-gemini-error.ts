import { GeminiProxyState } from "../types";

export const formatGeminiMissingApiKeyError = (): string =>
	"⚠️ Сначала подключите Gemini API:\n/gemini_connect <api_key> [proxy_url]";

export const formatGeminiInvalidApiKeyError = (reason?: string | null): string => {
	const detail = reason?.trim() ? `\nПричина: ${reason.trim()}` : "";
	return (
		`🔑 API-ключ Gemini недействителен или отозван.${detail}\n\n` +
		"Обновите ключ командой:\n" +
		"/gemini_connect <api_key> [proxy_url]"
	);
};

export const formatGeminiLocationError = (config?: GeminiProxyState | null): string => {
	if (!config?.proxyUrl) {
		return (
			"🌍 Gemini API недоступен из текущего региона сервера (User location is not supported).\n\n" +
			"Вы можете задать и включить прокси:\n" +
			"/gemini_proxy https://gemini-proxy.example.workers.dev\n" +
			"/gemini_proxy on"
		);
	}

	if (!config.proxyEnabled) {
		return (
			"🌍 Gemini API недоступен из текущего региона сервера (User location is not supported).\n\n" +
			`У вас уже сохранён адрес прокси (${config.proxyUrl}), но он выключен.\n` +
			"Включите его командой:\n" +
			"/gemini_proxy on"
		);
	}

	return (
		"🌍 Gemini API недоступен из текущего региона (User location is not supported), даже через текущий прокси " +
		`(${config.proxyUrl}).\n\n` +
		"Проверьте адрес прокси или укажите другой:\n" +
		"/gemini_proxy <новый_url>"
	);
};
