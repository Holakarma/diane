import { Module } from "@nestjs/common";
import { GeminiModule } from "@/modules/gemini";
import { ReminderModule } from "@/modules/reminder";
import { ClassifyChatIntentUseCase, ProcessChatMessageUseCase } from "./application";
import { AssistantFacade } from "./assistant.facade";

@Module({
	imports: [GeminiModule, ReminderModule],
	providers: [ClassifyChatIntentUseCase, ProcessChatMessageUseCase, AssistantFacade],
	exports: [AssistantFacade],
})
export class AssistantModule {}
