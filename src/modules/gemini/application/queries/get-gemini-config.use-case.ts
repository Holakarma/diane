import { Injectable } from "@nestjs/common";
import { GeminiConfigEntity, GeminiConfigRepository } from "../../domain";

@Injectable()
export class GetGeminiConfigUseCase {
	constructor(private readonly configRepository: GeminiConfigRepository) {}

	execute(userId: string): Promise<GeminiConfigEntity | null> {
		return this.configRepository.findByUserId(userId);
	}
}
