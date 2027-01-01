import { Command, Ctx, Update } from "nestjs-telegraf";
import { Context } from "telegraf";
import { GeminiFacade } from "@/modules/gemini";
import { S3Facade } from "@/modules/s3";
import { UserEntity } from "@/modules/user";
import { normalizeTimeZone } from "@/shared";
import { Auth, CurrentUser } from "../../../shared";

@Update()
export class MeCommand {
	constructor(
		private readonly s3Facade: S3Facade,
		private readonly geminiFacade: GeminiFacade,
	) {}

	@Auth()
	@Command("me")
	async handle(@Ctx() ctx: Context, @CurrentUser() user: UserEntity): Promise<void> {
		const [s3Config, geminiConfig] = await Promise.all([
			this.s3Facade.findByUserId(user.id),
			this.geminiFacade.findByUserId(user.id),
		]);

		const s3Status = s3Config
			? `✅ Подключено\n• Endpoint: ${s3Config.endpoint}\n• Region: ${s3Config.region}\n• Bucket: ${s3Config.bucket}`
			: "❌ Не подключено (используйте /s3_connect)";

		const geminiProxyStatus = geminiConfig?.proxyEnabled ? "✅ Включён" : "⏸ Выключен";
		const geminiStatus = geminiConfig
			? `✅ Подключено\n• Прокси: ${geminiProxyStatus}\n• Адрес прокси: ${geminiConfig.proxyUrl ?? "не задан (настройка: /gemini_proxy <url>)"}`
			: "❌ Не подключено (используйте /gemini_connect <api_key> [proxy_url])";

		const timezone = normalizeTimeZone(user.timezone);

		await ctx.reply(
			`👤 Профиль:\n\nID: ${user.id}\nUsername: ${user.username}\nЧасовой пояс: ${timezone}\nДата регистрации: ${user.createdAt.toLocaleDateString("ru-RU")}\n\nS3 хранилище: ${s3Status}\n\nGemini API: ${geminiStatus}`,
		);
	}
}
