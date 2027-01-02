export const CHAT_INTENTS = { QUESTION: "question", REMINDER: "reminder" } as const;

export type ChatIntent = (typeof CHAT_INTENTS)[keyof typeof CHAT_INTENTS];

export const DEFAULT_FALLBACK_INTENT: ChatIntent = CHAT_INTENTS.REMINDER;
export const INTENT_CLASSIFICATION_MAX_TOKENS = 64;
export const QUESTION_ANSWER_MAX_TOKENS = 512;
export const CLASSIFIER_ACTIVE_REMINDERS_LIMIT = 20;

export const CHAT_INTENT_RESPONSE_SCHEMA: Record<string, unknown> = {
	type: "object",
	properties: {
		intent: { type: "string", enum: [CHAT_INTENTS.QUESTION, CHAT_INTENTS.REMINDER] },
	},
	required: ["intent"],
};
