import { Injectable } from "@nestjs/common";
import { LlmApiKeyValidatorPort } from "@/shared";
import { EnsureValidGeminiKeyUseCase } from "../../application";

@Injectable()
export class GeminiApiKeyValidatorAdapter extends LlmApiKeyValidatorPort {
	constructor(private readonly ensureValidGeminiKeyUseCase: EnsureValidGeminiKeyUseCase) {
		super();
	}

	ensureValidKey(userId: string): Promise<void> {
		return this.ensureValidGeminiKeyUseCase.execute(userId);
	}
}
