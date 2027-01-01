import { Command, Ctx, Update } from "nestjs-telegraf";
import { Context } from "telegraf";
import { formatReminderList, normalizeTimeZone } from "@/common";
import { ReminderService } from "@/reminder/reminder.service";
import { User } from "../../../generated/prisma/client";
import { Auth, CurrentUser } from "../decorators";

@Update()
export class RemindersCommand {
	constructor(private readonly reminderService: ReminderService) {}

	@Auth()
	@Command("reminders")
	async handle(@Ctx() ctx: Context, @CurrentUser() user: User): Promise<void> {
		const reminders = await this.reminderService.listPending(user.id);
		const timezone = normalizeTimeZone(user.timezone);

		if (reminders.length === 0) {
			await ctx.reply(
				`📭 Активных напоминаний нет.\n\nПросто напишите мне в чат, о чём и когда напомнить (часовой пояс: ${timezone}).`,
			);
			return;
		}

		await ctx.reply(formatReminderList(reminders, timezone));
	}
}
