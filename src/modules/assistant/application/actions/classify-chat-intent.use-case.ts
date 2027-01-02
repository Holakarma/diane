import { Injectable, Logger } from "@nestjs/common";
import { ReminderEntity } from "@/modules/reminder";
import { LlmTextGenerationPort } from "@/shared";
import {
	CHAT_INTENT_RESPONSE_SCHEMA,
	ChatIntent,
	DEFAULT_FALLBACK_INTENT,
	INTENT_CLASSIFICATION_MAX_TOKENS,
} from "../../constants";
import { buildIntentClassifierInstruction, formatUserMessageWithReply } from "../../helpers";
import { parseChatIntent } from "../../utils";

export interface ClassifyChatIntentOptions {
	replyToMessageText?: string | null;
	activeReminders?: ReminderEntity[];
	timezone?: string;
}

@Injectable()
export class ClassifyChatIntentUseCase {
	private readonly logger = new Logger(ClassifyChatIntentUseCase.name);

	constructor(private readonly llmTextGeneration: LlmTextGenerationPort) {}

	async execute(
		userId: string,
		message: string,
		options?: ClassifyChatIntentOptions,
	): Promise<ChatIntent | null> {
		const response = await this.llmTextGeneration.generateText(userId, {
			input: formatUserMessageWithReply(message, options?.replyToMessageText),
			systemInstruction: buildIntentClassifierInstruction({
				activeReminders: options?.activeReminders,
				timezone: options?.timezone,
			}),
			maxOutputTokens: INTENT_CLASSIFICATION_MAX_TOKENS,
			responseSchema: CHAT_INTENT_RESPONSE_SCHEMA,
		});

		if (!response) {
			return null;
		}

		const intent = parseChatIntent(response.text);
		if (!intent) {
			this.logger.warn(
				`Could not parse chat intent for user ${userId}; falling back to "${DEFAULT_FALLBACK_INTENT}".`,
			);
			return DEFAULT_FALLBACK_INTENT;
		}

		return intent;
	}
}
