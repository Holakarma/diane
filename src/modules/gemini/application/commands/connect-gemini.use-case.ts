import { Injectable } from "@nestjs/common";
import { GeminiConfigRepository, GeminiInvalidApiKeyError, GeminiLlmGateway } from "../../domain";
import { GeminiConfigWithValidation } from "../dto";

@Injectable()
export class ConnectGeminiUseCase {
	constructor(
		private readonly configRepository: GeminiConfigRepository,
		private readonly llmGateway: GeminiLlmGateway,
	) {}

	async execute(
		userId: string,
		apiKey: string,
		proxyUrl?: string | null,
	): Promise<GeminiConfigWithValidation> {
		const existing = await this.configRepository.findByUserId(userId);
		const effectiveProxyUrl = proxyUrl !== undefined ? proxyUrl : (existing?.proxyUrl ?? null);
		const effectiveProxyEnabled = existing?.proxyEnabled ?? false;

		const validation = await this.llmGateway.validateKey({
			apiKey,
			proxyUrl: effectiveProxyUrl,
			proxyEnabled: effectiveProxyEnabled,
		});

		if (validation.status === "INVALID") {
			throw new GeminiInvalidApiKeyError(validation.error ?? undefined);
		}

		const config = await this.configRepository.upsert(userId, apiKey, proxyUrl, {
			status: validation.status,
			error: validation.error,
			validatedAt: validation.checkedAt,
		});

		return { config, validation };
	}
}
