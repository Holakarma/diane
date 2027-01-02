import { Injectable } from "@nestjs/common";
import {
	AssistantMessageReply,
	AssistantUserContext,
	ProcessChatMessageOptions,
	ProcessChatMessageUseCase,
} from "./application";

@Injectable()
export class AssistantFacade {
	constructor(private readonly processChatMessageUseCase: ProcessChatMessageUseCase) {}

	processMessage(
		user: AssistantUserContext,
		chatId: string,
		message: string,
		options?: ProcessChatMessageOptions,
	): Promise<AssistantMessageReply> {
		return this.processChatMessageUseCase.execute(user, chatId, message, options);
	}
}
