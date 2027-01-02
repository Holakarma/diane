import { Injectable } from "@nestjs/common";
import { LlmTextGenerationOptions, LlmTextGenerationResult } from "@/shared";
import { GeminiConfigRepository, GeminiLlmGateway } from "../../domain";

@Injectable()
export class GenerateTextUseCase {
	constructor(
		private readonly configRepository: GeminiConfigRepository,
		private readonly llmGateway: GeminiLlmGateway,
	) {}

	async execute(
		userId: string,
		options: LlmTextGenerationOptions,
	): Promise<LlmTextGenerationResult | null> {
		const config = await this.configRepository.findByUserId(userId);
		if (!config?.apiKey) {
			return null;
		}

		return this.llmGateway.generateText(
			{ apiKey: config.apiKey, proxyUrl: config.proxyUrl, proxyEnabled: config.proxyEnabled },
			options,
		);
	}
}
