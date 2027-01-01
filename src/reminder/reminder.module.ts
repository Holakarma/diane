import { Module } from "@nestjs/common";
import { GeminiModule } from "@/gemini/gemini.module";
import { ReminderService } from "./reminder.service";
import { ReminderAssistantService } from "./reminder-assistant.service";

@Module({
	imports: [GeminiModule],
	providers: [ReminderService, ReminderAssistantService],
	exports: [ReminderService, ReminderAssistantService],
})
export class ReminderModule {}
