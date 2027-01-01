import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import { classifyTelegramDeliveryError } from "../classify-telegram-delivery-error";

describe("classifyTelegramDeliveryError", () => {
	it("classifies 429 Too Many Requests as retryable and parses retry_after seconds to ms", () => {
		assert.deepEqual(
			classifyTelegramDeliveryError({
				response: {
					error_code: 429,
					description: "Too Many Requests: retry after 23",
					parameters: { retry_after: 23 },
				},
			}),
			{
				reason: "429: Too Many Requests: retry after 23",
				retryable: true,
				retryAfterMs: 23_000,
			},
		);

		assert.deepEqual(
			classifyTelegramDeliveryError({
				response: { error_code: 429, description: "Too Many Requests" },
			}),
			{ reason: "429: Too Many Requests", retryable: true, retryAfterMs: undefined },
		);
	});

	it("classifies Telegram 5xx errors as retryable", () => {
		for (const code of [500, 502, 503, 504]) {
			const res = classifyTelegramDeliveryError({
				response: { error_code: code, description: "Server Error" },
			});
			assert.equal(res.retryable, true);
			assert.equal(res.reason, `${code}: Server Error`);
		}
	});

	it("classifies network errors and timeouts as retryable", () => {
		const timeoutError = new Error("Telegram sendMessage timed out after 15000ms");
		timeoutError.name = "TimeoutError";

		for (const err of [
			timeoutError,
			new Error("connect ETIMEDOUT 149.154.167.220:443"),
			new Error("read ECONNRESET"),
			new Error("getaddrinfo EAI_AGAIN api.telegram.org"),
			new Error("fetch failed"),
			"unexpected string error",
		]) {
			assert.equal(classifyTelegramDeliveryError(err).retryable, true);
		}
	});

	it("classifies permanent Telegram 4xx errors (400/401/403/404) as non-retryable", () => {
		const permanentCases = [
			{ error_code: 403, description: "Forbidden: bot was blocked by the user" },
			{ error_code: 403, description: "Forbidden: user is deactivated" },
			{ error_code: 400, description: "Bad Request: chat not found" },
			{ error_code: 400, description: "Bad Request: message is too long" },
			{ error_code: 401, description: "Unauthorized" },
			{ error_code: 404, description: "Not Found" },
		];

		for (const response of permanentCases) {
			const res = classifyTelegramDeliveryError({ response });
			assert.equal(res.retryable, false);
			assert.equal(res.reason, `${response.error_code}: ${response.description}`);
		}
	});

	it("falls back to top-level numeric code when response object is absent", () => {
		const res = classifyTelegramDeliveryError(
			Object.assign(new Error("Forbidden"), { code: 403 }),
		);
		assert.equal(res.retryable, false);
		assert.equal(res.reason, "Forbidden");
	});
});
