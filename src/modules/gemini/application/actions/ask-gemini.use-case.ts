import { Injectable } from "@nestjs/common";
import { GeminiConfigRepository, GeminiLlmGateway } from "../../domain";

@Injectable()
export class AskGeminiUseCase {
	constructor(
		private readonly configRepository: GeminiConfigRepository,
		private readonly llmGateway: GeminiLlmGateway,
	) {}

	async execute(userId: string, question: string): Promise<string | null> {
		const config = await this.configRepository.findByUserId(userId);
		if (!config?.apiKey) {
			return null;
		}

		return this.llmGateway.ask(
			{ apiKey: config.apiKey, proxyUrl: config.proxyUrl, proxyEnabled: config.proxyEnabled },
			question,
		);
	}
}
