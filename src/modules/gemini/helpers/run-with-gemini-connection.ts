import {
	GeminiApiKeyMissingError,
	GeminiConfigRepository,
	GeminiConnectionConfig,
	GeminiInvalidApiKeyError,
	GeminiKeyStatus,
	GeminiLocationUnsupportedError,
} from "../domain";

const persistFailureStatusSafe = async (
	configRepository: GeminiConfigRepository,
	userId: string,
	status: GeminiKeyStatus,
	errorMessage: string,
): Promise<void> => {
	try {
		await configRepository.updateValidationStatus(userId, {
			status,
			error: errorMessage,
			validatedAt: new Date(),
		});
	} catch {
		// Never mask the original Gemini domain error with a secondary persistence error.
	}
};

export const runWithGeminiConnection = async <T>(
	configRepository: GeminiConfigRepository,
	userId: string,
	operation: (connection: GeminiConnectionConfig) => Promise<T>,
): Promise<T> => {
	const config = await configRepository.findByUserId(userId);
	if (!config?.apiKey) {
		throw new GeminiApiKeyMissingError();
	}

	try {
		return await operation({
			apiKey: config.apiKey,
			proxyUrl: config.proxyUrl,
			proxyEnabled: config.proxyEnabled,
		});
	} catch (error) {
		if (error instanceof GeminiInvalidApiKeyError) {
			await persistFailureStatusSafe(configRepository, userId, "INVALID", error.message);
		} else if (error instanceof GeminiLocationUnsupportedError) {
			await persistFailureStatusSafe(
				configRepository,
				userId,
				"LOCATION_UNSUPPORTED",
				error.message,
			);
		}
		throw error;
	}
};
