import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_GEMINI_MODEL, GEMINI_KEY_VALIDATION_TTL_MS } from "../../../constants";
import {
	GeminiApiKeyMissingError,
	GeminiConfigEntity,
	GeminiConfigRepository,
	GeminiInvalidApiKeyError,
	GeminiKeyValidationResult,
	GeminiLlmGateway,
	GeminiLocationUnsupportedError,
	GeminiValidationRecord,
} from "../../../domain";
import { EnsureValidGeminiKeyUseCase } from "../ensure-valid-gemini-key.use-case";

const makeConfig = (overrides: Partial<GeminiConfigEntity> = {}): GeminiConfigEntity => ({
	id: "cfg-1",
	userId: "u1",
	apiKey: "AIza-test-key",
	proxyUrl: null,
	proxyEnabled: false,
	validationStatus: "UNCHECKED",
	validationError: null,
	validatedAt: null,
	...overrides,
});

const createFakeRepo = (initial: GeminiConfigEntity | null) => {
	let current = initial ? { ...initial } : null;
	const statusUpdates: GeminiValidationRecord[] = [];
	const repo = {
		findByUserId: async () => (current ? { ...current } : null),
		updateValidationStatus: async (_userId: string, validation: GeminiValidationRecord) => {
			statusUpdates.push(validation);
			if (!current) throw new Error("Missing config");
			current = {
				...current,
				validationStatus: validation.status,
				validationError: validation.error,
				validatedAt: validation.validatedAt,
			};
			return { ...current };
		},
	} as unknown as GeminiConfigRepository;

	return { repo, statusUpdates, getCurrent: () => current };
};

const createFakeGateway = (result: GeminiKeyValidationResult) => {
	let calls = 0;
	const gateway = {
		validateKey: async () => {
			calls++;
			return result;
		},
	} as unknown as GeminiLlmGateway;
	return { gateway, getCalls: () => calls };
};

describe("EnsureValidGeminiKeyUseCase", () => {
	const now = new Date("2027-01-02T10:00:00.000Z");

	it("throws GeminiApiKeyMissingError when user has no configured key", async () => {
		const { repo } = createFakeRepo(null);
		const { gateway, getCalls } = createFakeGateway({
			status: "VALID",
			model: DEFAULT_GEMINI_MODEL,
			error: null,
			checkedAt: now,
		});
		const useCase = new EnsureValidGeminiKeyUseCase(repo, gateway);

		await assert.rejects(() => useCase.execute("u1", now), GeminiApiKeyMissingError);
		assert.equal(getCalls(), 0);
	});

	it("skips live metadata check when cached VALID status is still within TTL", async () => {
		const recentCheck = new Date(now.getTime() - 60_000);
		const { repo } = createFakeRepo(
			makeConfig({ validationStatus: "VALID", validatedAt: recentCheck }),
		);
		const { gateway, getCalls } = createFakeGateway({
			status: "INVALID",
			model: DEFAULT_GEMINI_MODEL,
			error: "should not be called",
			checkedAt: now,
		});
		const useCase = new EnsureValidGeminiKeyUseCase(repo, gateway);

		await useCase.execute("u1", now);
		assert.equal(getCalls(), 0);
	});

	it("fast-fails with GeminiInvalidApiKeyError without network when cached INVALID status is within TTL", async () => {
		const recentCheck = new Date(now.getTime() - 30_000);
		const { repo } = createFakeRepo(
			makeConfig({
				validationStatus: "INVALID",
				validationError: "API key not valid",
				validatedAt: recentCheck,
			}),
		);
		const { gateway, getCalls } = createFakeGateway({
			status: "VALID",
			model: DEFAULT_GEMINI_MODEL,
			error: null,
			checkedAt: now,
		});
		const useCase = new EnsureValidGeminiKeyUseCase(repo, gateway);

		await assert.rejects(() => useCase.execute("u1", now), GeminiInvalidApiKeyError);
		assert.equal(getCalls(), 0);
	});

	it("re-validates via models.get when VALID cache is stale and persists updated status", async () => {
		const staleCheck = new Date(now.getTime() - GEMINI_KEY_VALIDATION_TTL_MS - 1_000);
		const { repo, statusUpdates } = createFakeRepo(
			makeConfig({ validationStatus: "VALID", validatedAt: staleCheck }),
		);
		const { gateway, getCalls } = createFakeGateway({
			status: "INVALID",
			model: DEFAULT_GEMINI_MODEL,
			error: "API key expired",
			checkedAt: now,
		});
		const useCase = new EnsureValidGeminiKeyUseCase(repo, gateway);

		await assert.rejects(() => useCase.execute("u1", now), GeminiInvalidApiKeyError);
		assert.equal(getCalls(), 1);
		assert.equal(statusUpdates[0]?.status, "INVALID");
	});

	it("maps LOCATION_UNSUPPORTED validation outcome to GeminiLocationUnsupportedError and persists it", async () => {
		const { repo, statusUpdates } = createFakeRepo(
			makeConfig({ validationStatus: "UNCHECKED" }),
		);
		const { gateway, getCalls } = createFakeGateway({
			status: "LOCATION_UNSUPPORTED",
			model: DEFAULT_GEMINI_MODEL,
			error: "User location is not supported",
			checkedAt: now,
		});
		const useCase = new EnsureValidGeminiKeyUseCase(repo, gateway);

		await assert.rejects(() => useCase.execute("u1", now), GeminiLocationUnsupportedError);
		assert.equal(getCalls(), 1);
		assert.equal(statusUpdates[0]?.status, "LOCATION_UNSUPPORTED");
	});
});
