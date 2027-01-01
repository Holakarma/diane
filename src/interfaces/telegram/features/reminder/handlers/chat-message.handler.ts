import { Logger } from "@nestjs/common";
import { Ctx, On, Update } from "nestjs-telegraf";
import { GeminiFacade, GeminiLocationUnsupportedError } from "@/modules/gemini";
import { ReminderFacade } from "@/modules/reminder";
import { UserEntity } from "@/modules/user";
import {
	Auth,
	CurrentUser,
	formatGeminiLocationError,
	SessionWithScenes,
	TextMessageContext,
} from "../../../shared";

@Update()
export class ChatMessageHandler {
	private readonly logger = new Logger(ChatMessageHandler.name);

	constructor(
		private readonly reminderFacade: ReminderFacade,
		private readonly geminiFacade: GeminiFacade,
	) {}

	@Auth()
	@On("text")
	async handleText(
		@Ctx() ctx: TextMessageContext,
		@CurrentUser() user: UserEntity,
	): Promise<void> {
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
			const reply = await this.reminderFacade.processMessage(user, chatId, text);
			await ctx.reply(reply.text);
		} catch (error) {
			const reason = error instanceof Error ? error.message : String(error);
			this.logger.error(`Failed to process message for user ${user.id}: ${reason}`);

			if (error instanceof GeminiLocationUnsupportedError) {
				const config = await this.geminiFacade.findByUserId(user.id);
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
