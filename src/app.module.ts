import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { ScheduleModule } from "@nestjs/schedule";
import { PrismaModule } from "./prisma/prisma.module";
import { ReminderModule } from "./reminder/reminder.module";
import { S3Module } from "./s3/s3.module";
import { TelegramModule } from "./telegram/telegram.module";
import { UserModule } from "./user/user.module";

@Module({
	imports: [
		ConfigModule.forRoot({ isGlobal: true, envFilePath: ".env" }),
		ScheduleModule.forRoot(),
		PrismaModule,
		UserModule,
		S3Module,
		ReminderModule,
		TelegramModule,
	],
})
export class AppModule {}
