import { Injectable } from "@nestjs/common";
import { ReminderEntity, ReminderFacade, ReminderReplyContext } from "@/modules/reminder";
import { LlmTextGenerationPort } from "@/shared";
import { CHAT_INTENTS, QUESTION_ANSWER_MAX_TOKENS } from "../../constants";
import { buildQuestionSystemInstruction, formatUserMessageWithReply } from "../../helpers";
import { AssistantMessageReply, AssistantUserContext, ProcessChatMessageOptions } from "../dto";
import { ClassifyChatIntentUseCase } from "./classify-chat-intent.use-case";

@Injectable()
export class ProcessChatMessageUseCase {
	constructor(
		private readonly classifyChatIntentUseCase: ClassifyChatIntentUseCase,
		private readonly llmTextGeneration: LlmTextGenerationPort,
		private readonly reminderFacade: ReminderFacade,
	) {}

	async execute(
		user: AssistantUserContext,
		chatId: string,
		message: string,
		options?: ProcessChatMessageOptions,
	): Promise<AssistantMessageReply> {
		const now = options?.now ?? new Date();
		const replyContext = options?.replyContext;

		if (replyContext?.replyToMessageId) {
			const linkedReminders = await this.reminderFacade.findByMessage(
				user.id,
				chatId,
				replyContext.replyToMessageId,
			);
			if (linkedReminders.length > 0) {
				return this.delegateToReminder(user, chatId, message, now, {
					replyContext: { ...replyContext, linkedReminders },
				});
			}
		}

		const activeReminders = await this.reminderFacade.listPending(user.id);
		const intent = await this.classifyChatIntentUseCase.execute(user.id, message, {
			replyToMessageText: replyContext?.replyToMessageText,
			activeReminders,
			timezone: user.timezone,
		});
		if (!intent) {
			return { hasApiKey: false, intent: null, text: "", affectedReminderIds: [] };
		}

		if (intent === CHAT_INTENTS.REMINDER) {
			return this.delegateToReminder(user, chatId, message, now, {
				replyContext,
				activeReminders,
			});
		}

		const answer = await this.llmTextGeneration.generateText(user.id, {
			input: formatUserMessageWithReply(message, replyContext?.replyToMessageText),
			systemInstruction: buildQuestionSystemInstruction(),
			maxOutputTokens: QUESTION_ANSWER_MAX_TOKENS,
		});

		if (!answer) {
			return { hasApiKey: false, intent, text: "", affectedReminderIds: [] };
		}

		return { hasApiKey: true, intent, text: answer.text, affectedReminderIds: [] };
	}

	private async delegateToReminder(
		user: AssistantUserContext,
		chatId: string,
		message: string,
		now: Date,
		context: { replyContext?: ReminderReplyContext; activeReminders?: ReminderEntity[] },
	): Promise<AssistantMessageReply> {
		const reminderReply = await this.reminderFacade.processMessage(user, chatId, message, {
			now,
			replyContext: context.replyContext,
			activeReminders: context.activeReminders,
		});
		return {
			hasApiKey: reminderReply.hasApiKey,
			intent: CHAT_INTENTS.REMINDER,
			text: reminderReply.text,
			affectedReminderIds: reminderReply.affectedReminderIds,
		};
	}
}
