import { Command, Ctx, Update } from "nestjs-telegraf";
import { Context } from "telegraf";
import { GeminiService } from "@/gemini/gemini.service";
import { S3Service } from "@/s3/s3.service";
import { User } from "../../../generated/prisma/client";
import { Auth, CurrentUser } from "../decorators";

@Update()
export class MeCommand {
	constructor(
		private readonly s3Service: S3Service,
		private readonly geminiService: GeminiService,
	) {}

	@Auth()
	@Command("me")
	async handle(@Ctx() ctx: Context, @CurrentUser() user: User): Promise<void> {
		const [s3Config, geminiConfig] = await Promise.all([
			this.s3Service.findByUserId(user.id),
			this.geminiService.findByUserId(user.id),
		]);

		const s3Status = s3Config
			? `✅ Подключено\n• Endpoint: ${s3Config.endpoint}\n• Region: ${s3Config.region}\n• Bucket: ${s3Config.bucket}`
			: "❌ Не подключено (используйте /s3_connect)";

		const geminiProxyStatus = geminiConfig?.proxyEnabled ? "✅ Включён" : "⏸ Выключен";
		const geminiStatus = geminiConfig
			? `✅ Подключено\n• Прокси: ${geminiProxyStatus}\n• Адрес прокси: ${geminiConfig.proxyUrl ?? "не задан (/gemini_proxy)"}`
			: "❌ Не подключено (используйте /gemini_connect)";

		await ctx.reply(
			`👤 Профиль:\n\nID: ${user.id}\nUsername: ${user.username}\nЧасовой пояс: ${user.timezone}\nДата регистрации: ${user.createdAt.toLocaleDateString("ru-RU")}\n\nS3 хранилище: ${s3Status}\n\nGemini API: ${geminiStatus}`,
		);
	}
}
