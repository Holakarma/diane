import { Injectable } from "@nestjs/common";
import {
	HasLlmApiKeyValidator,
	LlmApiKeyValidatorPort,
	LlmTextGenerationOptions,
	LlmTextGenerationResult,
	RequireValidApiKey,
} from "@/shared";
import { GeminiConfigRepository, GeminiLlmGateway } from "../../domain";
import { runWithGeminiConnection } from "../../helpers";

@Injectable()
export class GenerateTextUseCase implements HasLlmApiKeyValidator {
	constructor(
		readonly apiKeyValidator: LlmApiKeyValidatorPort,
		private readonly configRepository: GeminiConfigRepository,
		private readonly llmGateway: GeminiLlmGateway,
	) {}

	@RequireValidApiKey()
	execute(userId: string, options: LlmTextGenerationOptions): Promise<LlmTextGenerationResult> {
		return runWithGeminiConnection(this.configRepository, userId, (connection) =>
			this.llmGateway.generateText(connection, options),
		);
	}
}
