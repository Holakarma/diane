import { Injectable } from "@nestjs/common";
import {
	HasLlmApiKeyValidator,
	LlmApiKeyValidatorPort,
	LlmChatWithToolsOptions,
	LlmChatWithToolsResult,
	RequireValidApiKey,
} from "@/shared";
import { GeminiConfigRepository, GeminiLlmGateway } from "../../domain";
import { runWithGeminiConnection } from "../../helpers";

@Injectable()
export class ChatWithToolsUseCase implements HasLlmApiKeyValidator {
	constructor(
		readonly apiKeyValidator: LlmApiKeyValidatorPort,
		private readonly configRepository: GeminiConfigRepository,
		private readonly llmGateway: GeminiLlmGateway,
	) {}

	@RequireValidApiKey()
	execute(userId: string, options: LlmChatWithToolsOptions): Promise<LlmChatWithToolsResult> {
		return runWithGeminiConnection(this.configRepository, userId, (connection) =>
			this.llmGateway.chatWithTools(connection, options),
		);
	}
}
