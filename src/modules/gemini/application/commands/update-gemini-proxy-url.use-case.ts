import { Injectable } from "@nestjs/common";
import { GeminiConfigRepository, GeminiLlmGateway } from "../../domain";
import { validateAndPersistGeminiConfig } from "../../helpers";
import { GeminiConfigWithValidation } from "../dto";

@Injectable()
export class UpdateGeminiProxyUrlUseCase {
	constructor(
		private readonly configRepository: GeminiConfigRepository,
		private readonly llmGateway: GeminiLlmGateway,
	) {}

	async execute(
		userId: string,
		proxyUrl: string | null,
	): Promise<GeminiConfigWithValidation | null> {
		const existing = await this.configRepository.findByUserId(userId);
		if (!existing) {
			return null;
		}

		const updated = await this.configRepository.updateProxyUrl(userId, proxyUrl);
		return validateAndPersistGeminiConfig(this.configRepository, this.llmGateway, updated);
	}
}
