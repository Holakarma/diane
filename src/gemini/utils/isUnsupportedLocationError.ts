const UNSUPPORTED_LOCATION_PATTERN = /user location is not supported/i;
const MAX_ERROR_INSPECTION_DEPTH = 3;

const collectErrorMessages = (value: unknown, depth: number): string[] => {
	if (depth > MAX_ERROR_INSPECTION_DEPTH || value === null || value === undefined) {
		return [];
	}

	if (typeof value === "string") {
		return [value];
	}

	if (typeof value !== "object") {
		return [];
	}

	const record = value as Record<string, unknown>;
	const messages: string[] = [];

	if (typeof record.message === "string") {
		messages.push(record.message);
	}
	if (typeof record.statusText === "string") {
		messages.push(record.statusText);
	}

	for (const key of ["body", "error", "cause", "response"]) {
		if (key in record) {
			messages.push(...collectErrorMessages(record[key], depth + 1));
		}
	}

	return messages;
};

export const isGeminiUnsupportedLocationError = (error: unknown): boolean => {
	const messages = collectErrorMessages(error, 0);
	return messages.some((message) => UNSUPPORTED_LOCATION_PATTERN.test(message));
};
