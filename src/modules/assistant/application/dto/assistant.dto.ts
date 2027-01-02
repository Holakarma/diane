import { ChatIntent } from "../../constants";

export interface AssistantUserContext {
	id: string;
	timezone: string;
}

export interface ChatReplyContext {
	replyToMessageId?: string | null;
	replyToMessageText?: string | null;
}

export interface ProcessChatMessageOptions {
	now?: Date;
	replyContext?: ChatReplyContext;
}

export interface AssistantMessageReply {
	hasApiKey: boolean;
	intent: ChatIntent | null;
	text: string;
	affectedReminderIds: string[];
}
