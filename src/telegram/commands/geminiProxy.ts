import { Command, Ctx, Update } from "nestjs-telegraf";
import { getCommandArgs, normalizeHttpBaseUrl } from "@/common";
import { GeminiService } from "@/gemini/gemini.service";
import { User } from "../../../generated/prisma/client";
import {
	GEMINI_PROXY_CLEAR_KEYWORDS,
	GEMINI_PROXY_DISABLE_KEYWORDS,
	GEMINI_PROXY_ENABLE_KEYWORDS,
} from "../constants";
import { Auth, CurrentUser } from "../decorators";
import { TextMessageContext } from "../types";

@Update()
export class GeminiProxyCommand {
	constructor(private readonly geminiService: GeminiService) {}

	@Auth()
	@Command("gemini_proxy")
	async handle(@Ctx() ctx: TextMessageContext, @CurrentUser() user: User): Promise<void> {
		const args = getCommandArgs(ctx.message.text);
		const config = await this.geminiService.findByUserId(user.id);

		if (args.length === 0) {
			if (!config) {
				await ctx.reply(
					"Сначала привяжите Gemini API ключ: /gemini_connect <api_key>\n\nПосле этого вы сможете задать и включить прокси:\n/gemini_proxy https://gemini-proxy.example.workers.dev\n/gemini_proxy on",
				);
				return;
			}

			const statusLabel = config.proxyEnabled ? "✅ Включён" : "⏸ Выключен";
			const currentProxy = config.proxyUrl ?? "не задан";
			await ctx.reply(
				`🌐 Прокси для Gemini:\n• Статус: ${statusLabel}\n• Адрес: ${currentProxy}\n\nКоманды:\n/gemini_proxy https://gemini-proxy.example.workers.dev — задать адрес\n/gemini_proxy on — включить прокси\n/gemini_proxy off — выключить прокси\n/gemini_proxy clear — удалить адрес`,
			);
			return;
		}

		if (!config) {
			await ctx.reply("Сначала привяжите Gemini API ключ: /gemini_connect <api_key>");
			return;
		}

		const candidate = args[0].trim();
		const normalizedKeyword = candidate.toLowerCase();

		if (GEMINI_PROXY_ENABLE_KEYWORDS.has(normalizedKeyword)) {
			const result = await this.geminiService.setProxyEnabled(user.id, true);
			if (!result.ok) {
				await ctx.reply(
					"❌ Сначала задайте адрес прокси:\n/gemini_proxy https://gemini-proxy.example.workers.dev",
				);
				return;
			}

			await ctx.reply(`✅ Прокси для Gemini включён (${result.proxyUrl}).`);
			return;
		}

		if (GEMINI_PROXY_DISABLE_KEYWORDS.has(normalizedKeyword)) {
			await this.geminiService.setProxyEnabled(user.id, false);
			await ctx.reply(
				"⏸ Прокси для Gemini выключен. Сохранённый адрес остался в настройках — включить обратно можно командой /gemini_proxy on.",
			);
			return;
		}

		if (GEMINI_PROXY_CLEAR_KEYWORDS.has(normalizedKeyword)) {
			await this.geminiService.updateProxyUrl(user.id, null);
			await ctx.reply("🗑 Адрес прокси удалён, проксирование выключено.");
			return;
		}

		const normalizedUrl = normalizeHttpBaseUrl(candidate);
		if (!normalizedUrl) {
			await ctx.reply(
				"❌ Некорректный URL прокси.\nУкажите адрес с http:// или https:// без query-параметров, например:\n/gemini_proxy https://gemini-proxy.example.workers.dev",
			);
			return;
		}

		const updated = await this.geminiService.updateProxyUrl(user.id, normalizedUrl);
		const stateHint = updated?.proxyEnabled
			? "Прокси сейчас включён и будет использовать новый адрес."
			: "Прокси сейчас выключен. Чтобы включить, отправьте:\n/gemini_proxy on";

		await ctx.reply(`✅ Адрес прокси сохранён: ${normalizedUrl}\n\n${stateHint}`);
	}
}
