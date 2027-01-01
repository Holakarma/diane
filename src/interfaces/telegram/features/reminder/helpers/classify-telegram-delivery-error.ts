import { ClassifiedTelegramDeliveryError } from "../types";

interface TelegramErrorLike {
	message?: unknown;
	code?: unknown;
	response?: {
		error_code?: unknown;
		description?: unknown;
		parameters?: { retry_after?: unknown };
	};
}

const PERMANENT_HTTP_STATUS_CODES = new Set([400, 401, 403, 404]);

const extractErrorCode = (error: TelegramErrorLike): number | undefined => {
	const responseCode = error.response?.error_code;
	if (typeof responseCode === "number") {
		return responseCode;
	}
	if (typeof error.code === "number") {
		return error.code;
	}
	return undefined;
};

const extractRetryAfterMs = (error: TelegramErrorLike): number | undefined => {
	const retryAfterSeconds = error.response?.parameters?.retry_after;
	if (
		typeof retryAfterSeconds === "number" &&
		Number.isFinite(retryAfterSeconds) &&
		retryAfterSeconds > 0
	) {
		return Math.ceil(retryAfterSeconds * 1000);
	}
	return undefined;
};

const extractErrorReason = (error: unknown, candidate: TelegramErrorLike): string => {
	const description = candidate.response?.description;
	if (typeof description === "string" && description.trim()) {
		const code = extractErrorCode(candidate);
		return code ? `${code}: ${description.trim()}` : description.trim();
	}
	if (error instanceof Error && error.message.trim()) {
		return error.message.trim();
	}
	return String(error);
};

export const classifyTelegramDeliveryError = (error: unknown): ClassifiedTelegramDeliveryError => {
	const candidate = (error && typeof error === "object" ? error : {}) as TelegramErrorLike;
	const errorCode = extractErrorCode(candidate);
	const reason = extractErrorReason(error, candidate);

	if (errorCode === 429) {
		return { reason, retryable: true, retryAfterMs: extractRetryAfterMs(candidate) };
	}

	if (errorCode !== undefined && errorCode >= 500 && errorCode <= 599) {
		return { reason, retryable: true };
	}

	if (errorCode !== undefined && PERMANENT_HTTP_STATUS_CODES.has(errorCode)) {
		return { reason, retryable: false };
	}

	return { reason, retryable: true };
};
