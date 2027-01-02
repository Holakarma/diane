import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_GEMINI_MODEL } from "../../../constants";
import {
	GeminiConfigEntity,
	GeminiConfigRepository,
	GeminiInvalidApiKeyError,
	GeminiKeyValidationResult,
	GeminiLlmGateway,
	GeminiValidationRecord,
} from "../../../domain";
import { ConnectGeminiUseCase } from "../connect-gemini.use-case";

describe("ConnectGeminiUseCase", () => {
	const checkedAt = new Date("2027-01-02T10:00:00.000Z");

	const createMocks = (validation: GeminiKeyValidationResult) => {
		const upserts: Array<{
			userId: string;
			apiKey: string;
			proxyUrl?: string | null;
			validation?: GeminiValidationRecord;
		}> = [];

		const repo = {
			findByUserId: async (): Promise<GeminiConfigEntity | null> => null,
			upsert: async (
				userId: string,
				apiKey: string,
				proxyUrl?: string | null,
				record?: GeminiValidationRecord,
			): Promise<GeminiConfigEntity> => {
				upserts.push({ userId, apiKey, proxyUrl, validation: record });
				return {
					id: "cfg-1",
					userId,
					apiKey,
					proxyUrl: proxyUrl ?? null,
					proxyEnabled: false,
					validationStatus: record?.status ?? "UNCHECKED",
					validationError: record?.error ?? null,
					validatedAt: record?.validatedAt ?? null,
				};
			},
		} as unknown as GeminiConfigRepository;

		const gateway = { validateKey: async () => validation } as unknown as GeminiLlmGateway;

		return { repo, gateway, upserts };
	};

	it("rejects with GeminiInvalidApiKeyError and does not persist invalid keys", async () => {
		const { repo, gateway, upserts } = createMocks({
			status: "INVALID",
			model: DEFAULT_GEMINI_MODEL,
			error: "API key not valid",
			checkedAt,
		});

		const useCase = new ConnectGeminiUseCase(repo, gateway);
		await assert.rejects(() => useCase.execute("u1", "bad-key"), GeminiInvalidApiKeyError);
		assert.equal(upserts.length, 0);
	});

	it("saves config with VALID status when metadata check succeeds", async () => {
		const { repo, gateway, upserts } = createMocks({
			status: "VALID",
			model: DEFAULT_GEMINI_MODEL,
			error: null,
			checkedAt,
		});

		const useCase = new ConnectGeminiUseCase(repo, gateway);
		const result = await useCase.execute("u1", "AIza-good-key");

		assert.equal(upserts.length, 1);
		assert.equal(result.config.validationStatus, "VALID");
		assert.equal(result.validation.status, "VALID");
	});

	it("still saves config with LOCATION_UNSUPPORTED status so user can configure /gemini_proxy", async () => {
		const { repo, gateway, upserts } = createMocks({
			status: "LOCATION_UNSUPPORTED",
			model: DEFAULT_GEMINI_MODEL,
			error: "User location is not supported",
			checkedAt,
		});

		const useCase = new ConnectGeminiUseCase(repo, gateway);
		const result = await useCase.execute("u1", "AIza-good-key", "https://proxy.example.dev");

		assert.equal(upserts.length, 1);
		assert.equal(result.config.validationStatus, "LOCATION_UNSUPPORTED");
		assert.equal(result.config.proxyUrl, "https://proxy.example.dev");
	});
});
