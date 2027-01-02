import { Module } from "@nestjs/common";
import { AssistantModule } from "@/modules/assistant";
import { GeminiModule } from "@/modules/gemini";
import { ReminderModule } from "@/modules/reminder";
import { TelegramSharedModule } from "../../shared";
import { RemindersCommand } from "./commands";
import { ChatMessageHandler } from "./handlers";
import { ReminderDueListener } from "./listeners";

@Module({
	imports: [TelegramSharedModule, ReminderModule, GeminiModule, AssistantModule],
	providers: [RemindersCommand, ReminderDueListener, ChatMessageHandler],
})
export class TelegramReminderModule {}
