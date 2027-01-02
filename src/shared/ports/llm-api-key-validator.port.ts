export abstract class LlmApiKeyValidatorPort {
	abstract ensureValidKey(userId: string): Promise<void>;
}

export interface HasLlmApiKeyValidator {
	readonly apiKeyValidator: LlmApiKeyValidatorPort;
}
