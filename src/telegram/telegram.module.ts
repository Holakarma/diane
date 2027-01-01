import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { TelegrafModule } from "nestjs-telegraf";
import { session } from "telegraf";
import { GeminiModule } from "@/gemini/gemini.module";
import { ReminderModule } from "@/reminder/reminder.module";
import { S3Module } from "@/s3/s3.module";
import { UserModule } from "@/user/user.module";
import {
	AskCommand,
	FileListCommand,
	GeminiConnectCommand,
	GeminiProxyCommand,
	MeCommand,
	RemindersCommand,
	S3ConnectCommand,
	StartCommand,
	TimezoneCommand,
} from "./commands";
import { AuthGuard } from "./guards";
import { ChatMessageHandler } from "./handlers";
import { ReminderScheduler } from "./schedulers";
import { S3ConnectWizard } from "./wizards";

@Module({
	imports: [
		TelegrafModule.forRootAsync({
			imports: [
				ConfigModule,
			],
			useFactory: (configService: ConfigService) => ({
				token: configService.getOrThrow<string>("TELEGRAM_BOT_TOKEN"),
				middlewares: [
					session(),
				],
			}),
			inject: [
				ConfigService,
			],
		}),
		UserModule,
		S3Module,
		GeminiModule,
		ReminderModule,
	],
	providers: [
		S3ConnectWizard,
		AuthGuard,
		StartCommand,
		AskCommand,
		FileListCommand,
		GeminiConnectCommand,
		GeminiProxyCommand,
		MeCommand,
		S3ConnectCommand,
		RemindersCommand,
		TimezoneCommand,
		ReminderScheduler,
		ChatMessageHandler,
	],
})
export class TelegramModule {}
