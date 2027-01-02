import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	classifyGeminiApiError,
	isGeminiInvalidApiKeyError,
	isGeminiUnsupportedLocationError,
} from "../classify-gemini-error";

describe("classifyGeminiApiError", () => {
	it("prioritizes LOCATION_UNSUPPORTED even on HTTP 400 responses", () => {
		const error = {
			status: 400,
			message: JSON.stringify({
				error: {
					code: 400,
					message: "User location is not supported for the API use.",
					status: "FAILED_PRECONDITION",
				},
			}),
		};

		const result = classifyGeminiApiError(error);
		assert.equal(result.kind, "LOCATION_UNSUPPORTED");
		assert.equal(result.reason, "User location is not supported for the API use.");
		assert.equal(isGeminiUnsupportedLocationError(error), true);
		assert.equal(isGeminiInvalidApiKeyError(error), false);
	});

	it("classifies API_KEY_INVALID, leaked/revoked keys, PERMISSION_DENIED, and HTTP 401 as INVALID_API_KEY", () => {
		const badKeyJson = new Error(
			JSON.stringify({
				error: {
					code: 400,
					message: "API key not valid. Please pass a valid API key.",
					status: "INVALID_ARGUMENT",
					details: [{ reason: "API_KEY_INVALID" }],
				},
			}),
		);
		const parsedBadKey = classifyGeminiApiError(badKeyJson);
		assert.equal(parsedBadKey.kind, "INVALID_API_KEY");
		assert.equal(parsedBadKey.reason, "API key not valid. Please pass a valid API key.");

		const leakedKey = { status: 403, message: "Your API key was reported as leaked." };
		assert.equal(classifyGeminiApiError(leakedKey).kind, "INVALID_API_KEY");

		const unauthenticated = { status: 401, message: "Request failed" };
		assert.equal(classifyGeminiApiError(unauthenticated).kind, "INVALID_API_KEY");

		const permissionDenied = { status: 403, body: '{"error":{"status":"PERMISSION_DENIED"}}' };
		assert.equal(classifyGeminiApiError(permissionDenied).kind, "INVALID_API_KEY");
	});

	it("does not misclassify proxy 403 HTML, 404 model not found, 429, 5xx, or timeouts as INVALID_API_KEY", () => {
		const proxyHtml403 = { status: 403, body: "<html>Attention Required! Cloudflare</html>" };
		assert.equal(classifyGeminiApiError(proxyHtml403).kind, "ERROR");

		const modelNotFound = { status: 404, message: "models/gemini-x is not found" };
		assert.equal(classifyGeminiApiError(modelNotFound).kind, "ERROR");

		const rateLimit = { status: 429, message: "Resource exhausted" };
		assert.equal(classifyGeminiApiError(rateLimit).kind, "ERROR");

		const timeout = new Error("Gemini key check timed out after 10000ms");
		assert.equal(classifyGeminiApiError(timeout).kind, "ERROR");
	});
});
