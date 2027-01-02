import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { EventEmitterModule } from "@nestjs/event-emitter";
import { ScheduleModule } from "@nestjs/schedule";
import { PrismaModule } from "@/infrastructure";
import { TelegramModule } from "@/interfaces/telegram";
import { AssistantModule } from "@/modules/assistant";
import { GeminiModule } from "@/modules/gemini";
import { ReminderModule } from "@/modules/reminder";
import { S3Module } from "@/modules/s3";
import { UserModule } from "@/modules/user";

@Module({
	imports: [
		ConfigModule.forRoot({ isGlobal: true, envFilePath: ".env" }),
		EventEmitterModule.forRoot(),
		ScheduleModule.forRoot(),
		PrismaModule,
		UserModule,
		S3Module,
		GeminiModule,
		ReminderModule,
		AssistantModule,
		TelegramModule,
	],
})
export class AppModule {}
