import { Module } from "@nestjs/common";
import { GeminiModule } from "@/modules/gemini";
import { TelegramSharedModule } from "../../shared";
import { AskCommand, GeminiConnectCommand, GeminiProxyCommand } from "./commands";

@Module({
	imports: [TelegramSharedModule, GeminiModule],
	providers: [AskCommand, GeminiConnectCommand, GeminiProxyCommand],
})
export class TelegramGeminiModule {}
