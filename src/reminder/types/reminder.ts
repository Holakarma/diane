import { Reminder } from "../../../generated/prisma/client";

export interface CreateReminderInput {
	userId: string;
	chatId: string;
	text: string;
	date: string;
	time?: string | null;
	timezone?: string | null;
	now?: Date;
}

export interface DueReminderWithUser extends Reminder {
	user: { timezone: string; telegramId: string };
}

export interface ResolvedReminderDateTime {
	remindAt: Date;
	hasTime: boolean;
	effectiveTime: string;
}

export interface ReminderAssistantReply {
	hasApiKey: boolean;
	text: string;
}
