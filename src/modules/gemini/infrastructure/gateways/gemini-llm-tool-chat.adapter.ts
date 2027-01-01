import { Injectable } from "@nestjs/common";
import { LlmChatWithToolsOptions, LlmChatWithToolsResult, LlmToolChatPort } from "@/shared";
import { ChatWithToolsUseCase } from "../../application";

@Injectable()
export class GeminiLlmToolChatAdapter extends LlmToolChatPort {
	constructor(private readonly chatWithToolsUseCase: ChatWithToolsUseCase) {
		super();
	}

	chatWithTools(
		userId: string,
		options: LlmChatWithToolsOptions,
	): Promise<LlmChatWithToolsResult | null> {
		return this.chatWithToolsUseCase.execute(userId, options);
	}
}
