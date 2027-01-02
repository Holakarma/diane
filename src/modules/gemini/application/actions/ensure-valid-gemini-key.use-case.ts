import { Injectable } from "@nestjs/common";
import { GEMINI_KEY_VALIDATION_TTL_MS } from "../../constants";
import {
	GeminiApiKeyMissingError,
	GeminiConfigRepository,
	GeminiInvalidApiKeyError,
	GeminiLlmGateway,
	GeminiLocationUnsupportedError,
} from "../../domain";
import { validateAndPersistGeminiConfig } from "../../helpers";

const isValidationFresh = (validatedAt: Date | null, now: Date, ttlMs: number): boolean =>
	validatedAt !== null && now.getTime() - validatedAt.getTime() < ttlMs;

@Injectable()
export class EnsureValidGeminiKeyUseCase {
	constructor(
		private readonly configRepository: GeminiConfigRepository,
		private readonly llmGateway: GeminiLlmGateway,
	) {}

	async execute(userId: string, now: Date = new Date()): Promise<void> {
		const config = await this.configRepository.findByUserId(userId);
		if (!config?.apiKey) {
			throw new GeminiApiKeyMissingError();
		}

		const fresh = isValidationFresh(config.validatedAt, now, GEMINI_KEY_VALIDATION_TTL_MS);
		if (fresh && config.validationStatus === "VALID") {
			return;
		}
		if (fresh && config.validationStatus === "INVALID") {
			throw new GeminiInvalidApiKeyError(config.validationError ?? undefined);
		}

		const { validation } = await validateAndPersistGeminiConfig(
			this.configRepository,
			this.llmGateway,
			config,
		);

		if (validation.status === "VALID") {
			return;
		}
		if (validation.status === "INVALID") {
			throw new GeminiInvalidApiKeyError(validation.error ?? undefined);
		}
		if (validation.status === "LOCATION_UNSUPPORTED") {
			throw new GeminiLocationUnsupportedError();
		}

		throw new Error(validation.error ?? "Failed to validate Gemini API key.");
	}
}
