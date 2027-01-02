import { Module } from "@nestjs/common";
import { GeminiModule } from "@/modules/gemini";
import { TelegramSharedModule } from "../../shared";
import { GeminiConnectCommand, GeminiProxyCommand } from "./commands";

@Module({
	imports: [TelegramSharedModule, GeminiModule],
	providers: [GeminiConnectCommand, GeminiProxyCommand],
})
export class TelegramGeminiModule {}
