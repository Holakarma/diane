import { Injectable } from "@nestjs/common";
import { LlmChatWithToolsOptions, LlmChatWithToolsResult } from "@/shared";
import { GeminiConfigRepository, GeminiLlmGateway } from "../../domain";

@Injectable()
export class ChatWithToolsUseCase {
	constructor(
		private readonly configRepository: GeminiConfigRepository,
		private readonly llmGateway: GeminiLlmGateway,
	) {}

	async execute(
		userId: string,
		options: LlmChatWithToolsOptions,
	): Promise<LlmChatWithToolsResult | null> {
		const config = await this.configRepository.findByUserId(userId);
		if (!config?.apiKey) {
			return null;
		}

		return this.llmGateway.chatWithTools(
			{ apiKey: config.apiKey, proxyUrl: config.proxyUrl, proxyEnabled: config.proxyEnabled },
			options,
		);
	}
}
