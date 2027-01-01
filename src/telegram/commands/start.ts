import { Ctx, Start, Update } from "nestjs-telegraf";
import { Context } from "telegraf";
import { UserService } from "@/user/user.service";

@Update()
export class StartCommand {
	constructor(private readonly userService: UserService) {}

	@Start()
	async handle(@Ctx() ctx: Context) {
		const telegramId = ctx.from?.id.toString();
		if (!telegramId) {
			return;
		}

		const existingUser = await this.userService.findByTelegramId(telegramId);
		if (existingUser) {
			await ctx.reply(
				"✅ Вы уже зарегистрированы!\n\nДоступные команды:\n/me — мой профиль и статус интеграций\n/s3_connect — подключить S3 хранилище\n/file_list — список из 10 объектов в подключенном бакете\n/gemini_connect <api_key> [proxy_url] — подключить Gemini API\n/gemini_proxy <url|on|off|clear> — настроить и переключить прокси для Gemini\n/reminders — активные напоминания\n/timezone <IANA> — настроить часовой пояс\n/cancel — отменить текущую операцию\n\nТакже можете просто писать в чат — я помогу поставить напоминание.",
			);
			return;
		}

		const username = ctx.from?.username || ctx.from?.first_name || `user_${telegramId}`;
		await this.userService.create({ username, telegramId });
		await ctx.reply(
			"👋 Добро пожаловать! Вы зарегистрированы.\n\nДоступные команды:\n/me — мой профиль и статус интеграций\n/s3_connect — подключить S3 хранилище\n/file_list — список из 10 объектов в подключенном бакете\n/gemini_connect <api_key> [proxy_url] — подключить Gemini API\n/gemini_proxy <url|on|off|clear> — настроить и переключить прокси для Gemini\n/reminders — активные напоминания\n/timezone <IANA> — настроить часовой пояс\n/cancel — отменить текущую операцию\n\nТакже можете просто писать в чат — я помогу поставить напоминание.",
		);
	}
}
