import { Command, Ctx, Update } from "nestjs-telegraf";
import { GeminiFacade } from "@/modules/gemini";
import { UserEntity } from "@/modules/user";
import { normalizeHttpBaseUrl } from "@/shared";
import { Auth, CurrentUser, getCommandArgs, TextMessageContext } from "../../../shared";

@Update()
export class GeminiConnectCommand {
	constructor(private readonly geminiFacade: GeminiFacade) {}

	@Auth()
	@Command("gemini_connect")
	async geminiConnectCommand(
		@Ctx() ctx: TextMessageContext,
		@CurrentUser() user: UserEntity,
	): Promise<void> {
		const args = getCommandArgs(ctx.message.text);
		if (args.length === 0 || args.length > 2) {
			await ctx.reply(
				"Укажите API-ключ Gemini (и опционально адрес прокси):\n/gemini_connect <api_key> [proxy_url]\n\nПримеры:\n/gemini_connect AIza...\n/gemini_connect AIza... https://gemini-proxy.example.workers.dev",
			);
			return;
		}

		const apiKey = args[0];
		let proxyUrl: string | undefined;

		if (args[1]) {
			const normalizedProxyUrl = normalizeHttpBaseUrl(args[1]);
			if (!normalizedProxyUrl) {
				await ctx.reply(
					"❌ Некорректный URL прокси.\nФормат: /gemini_connect <api_key> [proxy_url]\nПример: /gemini_connect AIza... https://gemini-proxy.example.workers.dev",
				);
				return;
			}
			proxyUrl = normalizedProxyUrl;
		}

		try {
			const config = await this.geminiFacade.connect(user.id, apiKey, proxyUrl);
			const proxyNote = proxyUrl
				? config.proxyEnabled
					? `\n• Адрес прокси сохранён: ${proxyUrl} (прокси включён)`
					: `\n• Адрес прокси сохранён: ${proxyUrl}\nЧтобы включить проксирование: /gemini_proxy on`
				: "";
			await ctx.reply(
				`✅ Gemini API ключ сохранён!${proxyNote}\n\nТеперь вы можете задавать вопросы через /ask <вопрос> или просто писать в чат для работы с напоминаниями.`,
			);
		} catch (error) {
			const reason = error instanceof Error ? error.message : "неизвестная ошибка.";
			await ctx.reply(`❌ Не удалось сохранить настройки Gemini:\n\n${reason}`);
		}
	}
}
