import { Command, Ctx, Update } from "nestjs-telegraf";
import { getCommandArgs, normalizeHttpBaseUrl } from "@/common";
import { GeminiService } from "@/gemini/gemini.service";
import { User } from "../../../generated/prisma/client";
import { Auth, CurrentUser } from "../decorators";
import { TextMessageContext } from "../types";

@Update()
export class GeminiConnectCommand {
	constructor(private readonly geminiService: GeminiService) {}

	@Auth()
	@Command("gemini_connect")
	async geminiConnectCommand(@Ctx() ctx: TextMessageContext, @CurrentUser() user: User) {
		const args = getCommandArgs(ctx.message.text);
		if (!args.length) {
			await ctx.reply("/gemini_connect <api_key> [proxy_url]");
			return;
		}

		const apiKey = args[0];
		let proxyUrl: string | undefined;

		if (args[1]) {
			const normalizedProxyUrl = normalizeHttpBaseUrl(args[1]);
			if (!normalizedProxyUrl) {
				await ctx.reply(
					"❌ Некорректный URL прокси.\nИспользуйте формат:\n/gemini_connect <api_key> https://gemini-proxy.example.workers.dev",
				);
				return;
			}
			proxyUrl = normalizedProxyUrl;
		}

		try {
			const config = await this.geminiService.connect(user.id, apiKey, proxyUrl);
			const proxyNote = proxyUrl
				? config.proxyEnabled
					? `\nАдрес прокси сохранён: ${proxyUrl} (прокси включён)`
					: `\nАдрес прокси сохранён: ${proxyUrl}\nЧтобы включить проксирование: /gemini_proxy on`
				: "";
			await ctx.reply(`gemini приклеен${proxyNote}`);
		} catch (error) {
			const reason = error instanceof Error ? error.message : "неизвестная ошибка.";
			await ctx.reply(`ошибка приклеивания gemini\n\n${reason}`);
		}
	}
}
