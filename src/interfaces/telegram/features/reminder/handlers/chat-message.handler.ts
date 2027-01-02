import { Logger } from "@nestjs/common";
import { Ctx, On, Update } from "nestjs-telegraf";
import { AssistantFacade, ChatReplyContext } from "@/modules/assistant";
import {
	GeminiApiKeyMissingError,
	GeminiFacade,
	GeminiInvalidApiKeyError,
	GeminiLocationUnsupportedError,
} from "@/modules/gemini";
import { ReminderFacade } from "@/modules/reminder";
import { UserEntity } from "@/modules/user";
import {
	Auth,
	CurrentUser,
	formatGeminiInvalidApiKeyError,
	formatGeminiLocationError,
	formatGeminiMissingApiKeyError,
	SessionWithScenes,
	TextMessageContext,
} from "../../../shared";

@Update()
export class ChatMessageHandler {
	private readonly logger = new Logger(ChatMessageHandler.name);

	constructor(
		private readonly assistantFacade: AssistantFacade,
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

		const replyContext = this.extractReplyContext(ctx);

		try {
			const reply = await this.assistantFacade.processMessage(user, chatId, text, {
				replyContext,
			});

			const sentMessage = await ctx.reply(reply.text || "❌ Gemini вернул пустой ответ.");
			if (reply.affectedReminderIds.length > 0 && sentMessage?.message_id) {
				await this.linkReminderMessageSafe(
					user.id,
					chatId,
					sentMessage.message_id.toString(),
					reply.affectedReminderIds,
				);
			}
		} catch (error) {
			await this.handleProcessingError(ctx, user.id, error);
		}
	}

	private async handleProcessingError(
		ctx: TextMessageContext,
		userId: string,
		error: unknown,
	): Promise<void> {
		if (error instanceof GeminiApiKeyMissingError) {
			await ctx.reply(formatGeminiMissingApiKeyError());
			return;
		}

		if (error instanceof GeminiInvalidApiKeyError) {
			this.logger.warn(`Invalid Gemini API key for user ${userId}: ${error.message}`);
			await ctx.reply(formatGeminiInvalidApiKeyError());
			return;
		}

		const reason = error instanceof Error ? error.message : String(error);
		this.logger.error(`Failed to process message for user ${userId}: ${reason}`);

		if (error instanceof GeminiLocationUnsupportedError) {
			const config = await this.geminiFacade.findByUserId(userId);
			await ctx.reply(formatGeminiLocationError(config));
			return;
		}

		await ctx.reply("❌ Не удалось обработать сообщение. Попробуйте позже.");
	}

	private extractReplyContext(ctx: TextMessageContext): ChatReplyContext | undefined {
		const reply = ctx.message.reply_to_message;
		if (!reply) {
			return undefined;
		}

		const replyText =
			"text" in reply && typeof reply.text === "string"
				? reply.text
				: "caption" in reply && typeof reply.caption === "string"
					? reply.caption
					: null;

		return { replyToMessageId: reply.message_id.toString(), replyToMessageText: replyText };
	}

	private async linkReminderMessageSafe(
		userId: string,
		chatId: string,
		messageId: string,
		reminderIds: string[],
	): Promise<void> {
		try {
			await this.reminderFacade.linkMessage(userId, chatId, messageId, reminderIds);
		} catch (error) {
			const reason = error instanceof Error ? error.message : String(error);
			this.logger.warn(
				`Failed to link reminder message ${messageId} for user ${userId}: ${reason}`,
			);
		}
	}

	private isInActiveScene(ctx: TextMessageContext): boolean {
		const session = (ctx as TextMessageContext & { session?: SessionWithScenes }).session;
		return Boolean(session?.__scenes?.current);
	}
}
