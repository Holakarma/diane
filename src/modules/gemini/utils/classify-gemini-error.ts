import { GEMINI_VALIDATION_ERROR_MAX_LENGTH } from "../constants";

const UNSUPPORTED_LOCATION_PATTERN = /user location is not supported/i;
const INVALID_API_KEY_PATTERNS: readonly RegExp[] = [
	/api[_\s-]*key[_\s-]*(invalid|not\s+valid|expired|revoked|missing|disabled|blocked|service_blocked|http_referrer_blocked|ip_address_blocked)/i,
	/invalid\s+api\s+key/i,
	/api\s+key\s+(?:not\s+valid|expired|was\s+reported\s+as\s+leaked|is\s+invalid)/i,
	/unauthenticated/i,
	/permission[_\s-]*denied/i,
	/consumer.*suspended/i,
];
const MAX_ERROR_INSPECTION_DEPTH = 3;

export type GeminiErrorKind = "LOCATION_UNSUPPORTED" | "INVALID_API_KEY" | "ERROR";

export interface ClassifiedGeminiError {
	kind: GeminiErrorKind;
	reason: string;
}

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

const extractStatusCode = (value: unknown, depth = 0): number | null => {
	if (depth > MAX_ERROR_INSPECTION_DEPTH || !value || typeof value !== "object") {
		return null;
	}

	const record = value as Record<string, unknown>;
	for (const key of ["status", "statusCode", "code"]) {
		const candidate = record[key];
		if (typeof candidate === "number" && Number.isFinite(candidate)) {
			return candidate;
		}
	}

	for (const nestedKey of ["error", "response", "cause"]) {
		if (nestedKey in record) {
			const nested = extractStatusCode(record[nestedKey], depth + 1);
			if (nested !== null) {
				return nested;
			}
		}
	}

	return null;
};

const extractReadableReason = (error: unknown, messages: string[]): string => {
	const raw =
		error instanceof Error && error.message.trim()
			? error.message.trim()
			: (messages.find((item) => item.trim().length > 0)?.trim() ??
				"Unknown Gemini API error");

	try {
		const parsed: unknown = JSON.parse(raw);
		if (parsed && typeof parsed === "object" && "error" in parsed) {
			const nested = (parsed as { error?: { message?: unknown } }).error;
			if (typeof nested?.message === "string" && nested.message.trim()) {
				return nested.message.trim().slice(0, GEMINI_VALIDATION_ERROR_MAX_LENGTH);
			}
		}
	} catch {
		// Fall back to plain message text.
	}

	return raw.slice(0, GEMINI_VALIDATION_ERROR_MAX_LENGTH);
};

export const isGeminiUnsupportedLocationError = (error: unknown): boolean => {
	const messages = collectErrorMessages(error, 0);
	return messages.some((message) => UNSUPPORTED_LOCATION_PATTERN.test(message));
};

export const isGeminiInvalidApiKeyError = (error: unknown): boolean => {
	const messages = collectErrorMessages(error, 0);
	if (messages.some((message) => UNSUPPORTED_LOCATION_PATTERN.test(message))) {
		return false;
	}

	if (extractStatusCode(error) === 401) {
		return true;
	}

	return messages.some((message) =>
		INVALID_API_KEY_PATTERNS.some((pattern) => pattern.test(message)),
	);
};

export const classifyGeminiApiError = (error: unknown): ClassifiedGeminiError => {
	const messages = collectErrorMessages(error, 0);
	const reason = extractReadableReason(error, messages);

	if (messages.some((message) => UNSUPPORTED_LOCATION_PATTERN.test(message))) {
		return { kind: "LOCATION_UNSUPPORTED", reason };
	}

	const isInvalidKey =
		extractStatusCode(error) === 401 ||
		messages.some((message) =>
			INVALID_API_KEY_PATTERNS.some((pattern) => pattern.test(message)),
		);
	if (isInvalidKey) {
		return { kind: "INVALID_API_KEY", reason };
	}

	return { kind: "ERROR", reason };
};
