import { Injectable } from "@nestjs/common";
import { GeminiConfigEntity, GeminiConfigRepository } from "../../domain";

@Injectable()
export class UpdateGeminiProxyUrlUseCase {
	constructor(private readonly configRepository: GeminiConfigRepository) {}

	async execute(userId: string, proxyUrl: string | null): Promise<GeminiConfigEntity | null> {
		const existing = await this.configRepository.findByUserId(userId);
		if (!existing) {
			return null;
		}

		return this.configRepository.updateProxyUrl(userId, proxyUrl);
	}
}
