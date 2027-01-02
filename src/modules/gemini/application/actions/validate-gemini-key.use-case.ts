import { Injectable } from "@nestjs/common";
import { GeminiConfigRepository, GeminiLlmGateway } from "../../domain";
import { validateAndPersistGeminiConfig } from "../../helpers";
import { GeminiConfigWithValidation } from "../dto";

@Injectable()
export class ValidateGeminiKeyUseCase {
	constructor(
		private readonly configRepository: GeminiConfigRepository,
		private readonly llmGateway: GeminiLlmGateway,
	) {}

	async execute(userId: string): Promise<GeminiConfigWithValidation | null> {
		const config = await this.configRepository.findByUserId(userId);
		if (!config?.apiKey) {
			return null;
		}

		return validateAndPersistGeminiConfig(this.configRepository, this.llmGateway, config);
	}
}
