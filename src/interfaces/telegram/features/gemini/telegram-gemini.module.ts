import { Module } from "@nestjs/common";
import { GeminiModule } from "@/modules/gemini";
import { TelegramSharedModule } from "../../shared";
import { GeminiCheckCommand, GeminiConnectCommand, GeminiProxyCommand } from "./commands";

@Module({
	imports: [TelegramSharedModule, GeminiModule],
	providers: [GeminiConnectCommand, GeminiProxyCommand, GeminiCheckCommand],
})
export class TelegramGeminiModule {}
