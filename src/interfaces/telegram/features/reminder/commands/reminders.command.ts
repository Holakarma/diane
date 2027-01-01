import { Command, Ctx, Update } from "nestjs-telegraf";
import { formatFailedReminderList, formatReminderList, ReminderFacade } from "@/modules/reminder";
import { UserEntity } from "@/modules/user";
import { normalizeTimeZone } from "@/shared";
import { Auth, CurrentUser, getCommandArgs, TextMessageContext } from "../../../shared";
import { REMINDER_RETRY_SUBCOMMANDS } from "../constants";

@Update()
export class RemindersCommand {
	constructor(private readonly reminderFacade: ReminderFacade) {}

	@Auth()
	@Command("reminders")
	async handle(@Ctx() ctx: TextMessageContext, @CurrentUser() user: UserEntity): Promise<void> {
		const args = getCommandArgs(ctx.message.text);
		const subcommand = args[0]?.trim().toLowerCase();

		if (args.length > 0) {
			if (args.length === 1 && subcommand && REMINDER_RETRY_SUBCOMMANDS.has(subcommand)) {
				const requeued = await this.reminderFacade.retryFailed(user.id);
				if (requeued === 0) {
					await ctx.reply("📭 Неудачных напоминаний для повторной отправки нет.");
					return;
				}
				await ctx.reply(
					`🔄 Поставлено на повторную отправку: ${requeued}. Они придут в ближайшие 30 секунд.`,
				);
				return;
			}

			await ctx.reply(
				"❌ Неверные аргументы.\n\nФормат: /reminders [retry]\n• /reminders — показать активные и неудачные напоминания\n• /reminders retry — повторить отправку неудачных напоминаний",
			);
			return;
		}

		const [pending, failed] = await Promise.all([
			this.reminderFacade.listPending(user.id),
			this.reminderFacade.listFailed(user.id),
		]);
		const timezone = normalizeTimeZone(user.timezone);

		if (pending.length === 0 && failed.length === 0) {
			await ctx.reply(
				`📭 Активных напоминаний нет.\n\nПросто напишите мне в чат, о чём и когда напомнить (часовой пояс: ${timezone}).`,
			);
			return;
		}

		const sections: string[] = [];
		if (pending.length > 0) {
			sections.push(formatReminderList(pending, timezone));
		} else {
			sections.push(`📭 Активных напоминаний нет (часовой пояс: ${timezone}).`);
		}

		if (failed.length > 0) {
			sections.push(formatFailedReminderList(failed, timezone));
		}

		await ctx.reply(sections.join("\n\n"));
	}
}
