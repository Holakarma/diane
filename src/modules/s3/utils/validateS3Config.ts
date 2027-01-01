export const normalizeS3Endpoint = (rawEndpoint: string): string => {
	const trimmed = rawEndpoint.trim();
	if (!trimmed) {
		throw new Error("Endpoint не может быть пустым.");
	}

	let parsed: URL;
	try {
		parsed = new URL(trimmed);
	} catch {
		throw new Error("Некорректный endpoint URL. Укажите адрес с http:// или https://.");
	}

	if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
		throw new Error("Endpoint должен использовать протокол http:// или https://.");
	}

	return parsed.toString().replace(/\/+$/, "");
};

export const requireS3Field = (value: string, fieldName: string): string => {
	const trimmed = value.trim();
	if (!trimmed) {
		throw new Error(`Поле ${fieldName} не может быть пустым.`);
	}
	return trimmed;
};
