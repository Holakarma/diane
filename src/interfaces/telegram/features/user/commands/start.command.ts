import { Ctx, Start, Update } from "nestjs-telegraf";
import { Context } from "telegraf";
import { UserFacade } from "@/modules/user";

@Update()
export class StartCommand {
	constructor(private readonly userFacade: UserFacade) {}

	@Start()
	async handle(@Ctx() ctx: Context): Promise<void> {
		const telegramId = ctx.from?.id.toString();
		if (!telegramId) {
			return;
		}

		const existingUser = await this.userFacade.findByTelegramId(telegramId);
		if (existingUser) {
			await ctx.reply(
				"✅ Вы уже зарегистрированы!\n\nДоступные команды:\n/me — мой профиль и статус интеграций\n/s3_connect — подключить S3 хранилище\n/file_list — список из 10 объектов в подключенном бакете\n/gemini_connect <api_key> [proxy_url] — подключить Gemini API\n/gemini_proxy <url|on|off|clear> — настроить и переключить прокси для Gemini\n/reminders — активные напоминания\n/timezone <IANA> — настроить часовой пояс\n/cancel — отменить текущую операцию\n\nТакже можете просто писать в чат — я помогу поставить напоминание.",
			);
			return;
		}

		const username = ctx.from?.username || ctx.from?.first_name || `user_${telegramId}`;
		await this.userFacade.create({ username, telegramId });
		await ctx.reply(
			"👋 Добро пожаловать! Вы зарегистрированы.\n\nДоступные команды:\n/me — мой профиль и статус интеграций\n/s3_connect — подключить S3 хранилище\n/file_list — список из 10 объектов в подключенном бакете\n/gemini_connect <api_key> [proxy_url] — подключить Gemini API\n/gemini_proxy <url|on|off|clear> — настроить и переключить прокси для Gemini\n/reminders — активные напоминания\n/timezone <IANA> — настроить часовой пояс\n/cancel — отменить текущую операцию\n\nТакже можете просто писать в чат — я помогу поставить напоминание.",
		);
	}
}
