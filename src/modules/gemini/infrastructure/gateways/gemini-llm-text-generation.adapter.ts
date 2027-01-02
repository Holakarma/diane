import { Injectable } from "@nestjs/common";
import { LlmTextGenerationOptions, LlmTextGenerationPort, LlmTextGenerationResult } from "@/shared";
import { GenerateTextUseCase } from "../../application";

@Injectable()
export class GeminiLlmTextGenerationAdapter extends LlmTextGenerationPort {
	constructor(private readonly generateTextUseCase: GenerateTextUseCase) {
		super();
	}

	generateText(
		userId: string,
		options: LlmTextGenerationOptions,
	): Promise<LlmTextGenerationResult | null> {
		return this.generateTextUseCase.execute(userId, options);
	}
}
