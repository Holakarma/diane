import { Command, Ctx, Update } from "nestjs-telegraf";
import { GeminiFacade } from "@/modules/gemini";
import { UserEntity } from "@/modules/user";
import { normalizeHttpBaseUrl } from "@/shared";
import {
	Auth,
	CurrentUser,
	formatGeminiKeyCheckSummary,
	formatGeminiMissingApiKeyError,
	formatGeminiValidationOutcome,
	getCommandArgs,
	TextMessageContext,
} from "../../../shared";
import {
	GEMINI_PROXY_CLEAR_KEYWORDS,
	GEMINI_PROXY_DISABLE_KEYWORDS,
	GEMINI_PROXY_ENABLE_KEYWORDS,
} from "../constants";

@Update()
export class GeminiProxyCommand {
	constructor(private readonly geminiFacade: GeminiFacade) {}

	@Auth()
	@Command("gemini_proxy")
	async handle(@Ctx() ctx: TextMessageContext, @CurrentUser() user: UserEntity): Promise<void> {
		const args = getCommandArgs(ctx.message.text);
		const config = await this.geminiFacade.findByUserId(user.id);

		if (args.length === 0) {
			await this.replyCurrentStatus(ctx, config, user.timezone);
			return;
		}

		if (args.length > 1) {
			await ctx.reply(
				"❌ Неверное количество аргументов.\nФормат: /gemini_proxy [url|on|off|clear]",
			);
			return;
		}

		if (!config) {
			await ctx.reply(formatGeminiMissingApiKeyError());
			return;
		}

		await this.sendTypingSafe(ctx);
		await this.applyProxyCommand(ctx, user.id, args[0].trim());
	}

	private async replyCurrentStatus(
		ctx: TextMessageContext,
		config: Awaited<ReturnType<GeminiFacade["findByUserId"]>>,
		timezone: string,
	): Promise<void> {
		if (!config) {
			await ctx.reply(
				"⚠️ Сначала подключите Gemini API:\n/gemini_connect <api_key> [proxy_url]\n\nПосле этого вы сможете задать и включить прокси:\n/gemini_proxy https://gemini-proxy.example.workers.dev\n/gemini_proxy on",
			);
			return;
		}

		const statusLabel = config.proxyEnabled ? "✅ Включён" : "⏸ Выключен";
		const currentProxy = config.proxyUrl ?? "не задан";
		const keyStatus = formatGeminiKeyCheckSummary(config, timezone);
		await ctx.reply(
			`🌐 Прокси для Gemini:\n• Статус: ${statusLabel}\n• Адрес: ${currentProxy}\n• Проверка ключа: ${keyStatus}\n\nФормат: /gemini_proxy [url|on|off|clear]\n• /gemini_proxy https://gemini-proxy.example.workers.dev — задать адрес\n• /gemini_proxy on — включить прокси\n• /gemini_proxy off — выключить прокси\n• /gemini_proxy clear — удалить адрес\n• /gemini_check — проверить ключ вручную`,
		);
	}

	private async applyProxyCommand(
		ctx: TextMessageContext,
		userId: string,
		candidate: string,
	): Promise<void> {
		const normalizedKeyword = candidate.toLowerCase();

		if (GEMINI_PROXY_ENABLE_KEYWORDS.has(normalizedKeyword)) {
			await this.handleToggleProxy(ctx, userId, true);
			return;
		}

		if (GEMINI_PROXY_DISABLE_KEYWORDS.has(normalizedKeyword)) {
			await this.handleToggleProxy(ctx, userId, false);
			return;
		}

		if (GEMINI_PROXY_CLEAR_KEYWORDS.has(normalizedKeyword)) {
			const updated = await this.geminiFacade.updateProxyUrl(userId, null);
			const checkNote = updated
				? `\n\n${formatGeminiValidationOutcome(updated.config, updated.validation)}`
				: "";
			await ctx.reply(`🗑 Адрес прокси удалён, проксирование выключено.${checkNote}`);
			return;
		}

		const normalizedUrl = normalizeHttpBaseUrl(candidate);
		if (!normalizedUrl) {
			await ctx.reply(
				"❌ Некорректный URL прокси.\nУкажите адрес с http:// или https:// без query-параметров, например:\n/gemini_proxy https://gemini-proxy.example.workers.dev",
			);
			return;
		}

		const updated = await this.geminiFacade.updateProxyUrl(userId, normalizedUrl);
		const stateHint = updated?.config.proxyEnabled
			? "Прокси сейчас включён и использует новый адрес."
			: "Прокси сейчас выключен. Чтобы включить, отправьте:\n/gemini_proxy on";
		const checkNote = updated
			? `\n\n${formatGeminiValidationOutcome(updated.config, updated.validation)}`
			: "";

		await ctx.reply(`✅ Адрес прокси сохранён: ${normalizedUrl}\n\n${stateHint}${checkNote}`);
	}

	private async handleToggleProxy(
		ctx: TextMessageContext,
		userId: string,
		enabled: boolean,
	): Promise<void> {
		const result = await this.geminiFacade.setProxyEnabled(userId, enabled);
		if (!result.ok) {
			await ctx.reply(
				"❌ Сначала задайте адрес прокси:\n/gemini_proxy https://gemini-proxy.example.workers.dev",
			);
			return;
		}

		const outcome = formatGeminiValidationOutcome(result.config, result.validation);
		const header = enabled
			? `✅ Прокси для Gemini включён (${result.proxyUrl}).`
			: "⏸ Прокси для Gemini выключен. Сохранённый адрес остался в настройках — включить обратно можно командой /gemini_proxy on.";
		await ctx.reply(`${header}\n\n${outcome}`);
	}

	private async sendTypingSafe(ctx: TextMessageContext): Promise<void> {
		try {
			await ctx.sendChatAction("typing");
		} catch {
			// Ignore chat action failures.
		}
	}
}
