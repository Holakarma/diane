import { Logger } from "@nestjs/common";
import { Ctx, On, Update } from "nestjs-telegraf";
import { GeminiService } from "@/gemini/gemini.service";
import { isGeminiUnsupportedLocationError } from "@/gemini/utils";
import { ReminderAssistantService } from "@/reminder/reminder-assistant.service";
import { User } from "../../../generated/prisma/client";
import { Auth, CurrentUser } from "../decorators";
import { formatGeminiLocationError } from "../helpers";
import { TextMessageContext } from "../types";

interface SessionWithScenes {
	__scenes?: { current?: string };
}

@Update()
export class ChatMessageHandler {
	private readonly logger = new Logger(ChatMessageHandler.name);

	constructor(
		private readonly reminderAssistantService: ReminderAssistantService,
		private readonly geminiService: GeminiService,
	) {}

	@Auth()
	@On("text")
	async handleText(@Ctx() ctx: TextMessageContext, @CurrentUser() user: User): Promise<void> {
		const text = ctx.message.text.trim();
		if (!text || text.startsWith("/") || this.isInActiveScene(ctx)) {
			return;
		}

		const chatId = ctx.chat?.id.toString();
		if (!chatId) {
			return;
		}

		try {
			await ctx.sendChatAction("typing");
		} catch {
			// Ignore chat action failures.
		}

		try {
			const reply = await this.reminderAssistantService.processMessage(user, chatId, text);
			await ctx.reply(reply.text);
		} catch (error) {
			const reason = error instanceof Error ? error.message : String(error);
			this.logger.error(`Failed to process message for user ${user.id}: ${reason}`);

			if (isGeminiUnsupportedLocationError(error)) {
				const config = await this.geminiService.findByUserId(user.id);
				await ctx.reply(formatGeminiLocationError(config));
				return;
			}

			await ctx.reply("❌ Не удалось обработать сообщение. Попробуйте позже.");
		}
	}

	private isInActiveScene(ctx: TextMessageContext): boolean {
		const session = (ctx as TextMessageContext & { session?: SessionWithScenes }).session;
		return Boolean(session?.__scenes?.current);
	}
}
