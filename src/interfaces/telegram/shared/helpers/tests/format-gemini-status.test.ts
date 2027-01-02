import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GeminiConfigEntity } from "@/modules/gemini";
import { formatGeminiProfileStatus } from "../format-gemini-status";

const makeConfig = (overrides: Partial<GeminiConfigEntity> = {}): GeminiConfigEntity => ({
	id: "cfg-1",
	userId: "u1",
	apiKey: "AIza-key",
	proxyUrl: null,
	proxyEnabled: false,
	validationStatus: "VALID",
	validationError: null,
	validatedAt: new Date("2027-01-02T10:15:00.000Z"),
	...overrides,
});

describe("formatGeminiProfileStatus", () => {
	it("shows not connected hint when config is missing", () => {
		const output = formatGeminiProfileStatus(null, "Europe/Moscow");
		assert.match(output, /Не подключено/);
		assert.match(output, /\/gemini_connect/);
	});

	it("shows verified status with localized check timestamp when VALID", () => {
		const output = formatGeminiProfileStatus(makeConfig(), "Europe/Moscow");
		assert.match(output, /Подключено и проверено/);
		assert.match(output, /Валиден \(02\.01\.2027 в 13:15\)/);
	});

	it("shows invalid key, region-blocked, error, and unchecked statuses with actionable hints", () => {
		const invalid = formatGeminiProfileStatus(
			makeConfig({ validationStatus: "INVALID", validationError: "API key expired" }),
			"Europe/Moscow",
		);
		assert.match(invalid, /Ключ недействителен/);
		assert.match(invalid, /API key expired/);

		const geoBlocked = formatGeminiProfileStatus(
			makeConfig({ validationStatus: "LOCATION_UNSUPPORTED" }),
			"Europe/Moscow",
		);
		assert.match(geoBlocked, /заблокирован по региону/);
		assert.match(geoBlocked, /\/gemini_proxy/);

		const errored = formatGeminiProfileStatus(
			makeConfig({ validationStatus: "ERROR", validationError: "ETIMEDOUT" }),
			"Europe/Moscow",
		);
		assert.match(errored, /завершилась ошибкой/);
		assert.match(errored, /ETIMEDOUT/);

		const unchecked = formatGeminiProfileStatus(
			makeConfig({ validationStatus: "UNCHECKED", validatedAt: null }),
			"Europe/Moscow",
		);
		assert.match(unchecked, /ещё не проверялся/);
		assert.match(unchecked, /\/gemini_check/);
	});
});
