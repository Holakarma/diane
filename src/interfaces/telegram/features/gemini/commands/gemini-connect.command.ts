import { Command, Ctx, Update } from "nestjs-telegraf";
import { GeminiFacade, GeminiInvalidApiKeyError } from "@/modules/gemini";
import { UserEntity } from "@/modules/user";
import { normalizeHttpBaseUrl } from "@/shared";
import {
	Auth,
	CurrentUser,
	formatGeminiValidationOutcome,
	getCommandArgs,
	TextMessageContext,
} from "../../../shared";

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
			await ctx.sendChatAction("typing");
		} catch {
			// Ignore chat action failures.
		}

		try {
			const { config, validation } = await this.geminiFacade.connect(
				user.id,
				apiKey,
				proxyUrl,
			);
			const proxyNote = proxyUrl
				? config.proxyEnabled
					? `\n• Адрес прокси сохранён: ${proxyUrl} (прокси включён)`
					: `\n• Адрес прокси сохранён: ${proxyUrl}\nЧтобы включить проксирование: /gemini_proxy on`
				: "";

			if (validation.status === "VALID") {
				await ctx.reply(
					`✅ Gemini API ключ проверен и сохранён!${proxyNote}\n\nТеперь вы можете просто писать в чат — задавать вопросы или управлять напоминаниями.`,
				);
				return;
			}

			const outcome = formatGeminiValidationOutcome(config, validation);
			await ctx.reply(
				`⚠️ Gemini API ключ сохранён, но требует внимания.${proxyNote}\n\n${outcome}`,
			);
		} catch (error) {
			if (error instanceof GeminiInvalidApiKeyError) {
				await ctx.reply(
					`❌ API-ключ Gemini не прошёл проверку и не был сохранён.\nПричина: ${error.message}\n\nПроверьте ключ и попробуйте снова:\n/gemini_connect <api_key> [proxy_url]`,
				);
				return;
			}

			const reason = error instanceof Error ? error.message : "неизвестная ошибка.";
			await ctx.reply(`❌ Не удалось сохранить настройки Gemini:\n\n${reason}`);
		}
	}
}
