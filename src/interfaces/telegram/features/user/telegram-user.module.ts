import { Module } from "@nestjs/common";
import { GeminiModule } from "@/modules/gemini";
import { S3Module } from "@/modules/s3";
import { UserModule } from "@/modules/user";
import { TelegramSharedModule } from "../../shared";
import { MeCommand, StartCommand, TimezoneCommand } from "./commands";

@Module({
	imports: [TelegramSharedModule, UserModule, S3Module, GeminiModule],
	providers: [StartCommand, MeCommand, TimezoneCommand],
})
export class TelegramUserModule {}
