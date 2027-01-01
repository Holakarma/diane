import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { TelegrafModule } from "nestjs-telegraf";
import { session } from "telegraf";
import { TelegramGeminiModule } from "./features/gemini";
import { TelegramReminderModule } from "./features/reminder";
import { TelegramS3Module } from "./features/s3";
import { TelegramUserModule } from "./features/user";
import { TelegramSharedModule } from "./shared";
import { TelegramCommandsRegistrar } from "./telegram-commands.registrar";

@Module({
	imports: [
		TelegrafModule.forRootAsync({
			imports: [ConfigModule],
			useFactory: (configService: ConfigService) => ({
				token: configService.getOrThrow<string>("TELEGRAM_BOT_TOKEN"),
				middlewares: [session()],
			}),
			inject: [ConfigService],
		}),
		TelegramSharedModule,
		TelegramUserModule,
		TelegramS3Module,
		TelegramGeminiModule,
		// Регистрируется последним, так как содержит универсальный @On("text") обработчик.
		TelegramReminderModule,
	],
	providers: [TelegramCommandsRegistrar],
})
export class TelegramModule {}
