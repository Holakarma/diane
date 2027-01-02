import {
	GeminiConfigEntity,
	GeminiConfigRepository,
	GeminiKeyValidationResult,
	GeminiLlmGateway,
} from "../domain";

export interface ValidatedGeminiConfigResult {
	config: GeminiConfigEntity;
	validation: GeminiKeyValidationResult;
}

export const validateAndPersistGeminiConfig = async (
	configRepository: GeminiConfigRepository,
	llmGateway: GeminiLlmGateway,
	config: GeminiConfigEntity,
): Promise<ValidatedGeminiConfigResult> => {
	const validation = await llmGateway.validateKey({
		apiKey: config.apiKey,
		proxyUrl: config.proxyUrl,
		proxyEnabled: config.proxyEnabled,
	});

	const updatedConfig = await configRepository.updateValidationStatus(config.userId, {
		status: validation.status,
		error: validation.error,
		validatedAt: validation.checkedAt,
	});

	return { config: updatedConfig, validation };
};
