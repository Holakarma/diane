import { Injectable } from "@nestjs/common";
import { GeminiConfigEntity, GeminiConfigRepository } from "../../domain";

@Injectable()
export class ConnectGeminiUseCase {
	constructor(private readonly configRepository: GeminiConfigRepository) {}

	execute(userId: string, apiKey: string, proxyUrl?: string | null): Promise<GeminiConfigEntity> {
		return this.configRepository.upsert(userId, apiKey, proxyUrl);
	}
}
