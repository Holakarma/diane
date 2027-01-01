import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { InjectBot } from "nestjs-telegraf";
import { Context, Telegraf } from "telegraf";
import { REMINDER_CRON_EXPRESSION } from "@/reminder/constants";
import { ReminderService } from "@/reminder/reminder.service";

@Injectable()
export class ReminderScheduler implements OnModuleInit {
	private readonly logger = new Logger(ReminderScheduler.name);
	private isTickRunning = false;

	constructor(
		@InjectBot() private readonly bot: Telegraf<Context>,
		private readonly reminderService: ReminderService,
	) {}

	async onModuleInit(): Promise<void> {
		const recovered = await this.reminderService.recoverStuckProcessing(new Date());
		if (recovered > 0) {
			this.logger.warn(`Recovered ${recovered} stuck reminder(s) back to PENDING.`);
		}
	}

	@Cron(REMINDER_CRON_EXPRESSION)
	async handleDueReminders(): Promise<void> {
		if (this.isTickRunning) {
			return;
		}

		this.isTickRunning = true;
		try {
			const dueReminders = await this.reminderService.claimDueReminders(new Date());
			for (const reminder of dueReminders) {
				await this.deliverReminder(reminder.id, reminder.chatId, reminder.text);
			}
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			this.logger.error(`Reminder polling tick failed: ${message}`);
		} finally {
			this.isTickRunning = false;
		}
	}

	private async deliverReminder(reminderId: string, chatId: string, text: string): Promise<void> {
		try {
			await this.bot.telegram.sendMessage(chatId, `⏰ Напоминание:\n\n${text}`);
			await this.reminderService.markSent(reminderId);
		} catch (error) {
			const reason = error instanceof Error ? error.message : String(error);
			this.logger.warn(
				`Failed to deliver reminder ${reminderId} to chat ${chatId}: ${reason}`,
			);
			await this.reminderService.markFailed(reminderId, reason);
		}
	}
}
