export type ReminderStatus = "PENDING" | "PROCESSING" | "SENT" | "FAILED" | "CANCELLED";
export type RecurrenceFrequency = "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";

export interface ReminderRecurrence {
	frequency: RecurrenceFrequency;
	interval: number;
	daysOfWeek: number[];
	dayOfMonth: number | null;
	month: number | null;
	time: string;
}

export interface ReminderEntity {
	id: string;
	userId: string;
	chatId: string;
	text: string;
	remindAt: Date;
	nextAttemptAt: Date;
	hasTime: boolean;
	recurrence: ReminderRecurrence | null;
	status: ReminderStatus;
	attempts: number;
	lockedAt: Date | null;
	error: string | null;
	sentAt: Date | null;
	createdAt: Date;
	updatedAt: Date;
}

export interface DueReminderEntity extends ReminderEntity {
	userTimezone: string;
}

export interface ResolvedReminderDateTime {
	remindAt: Date;
	hasTime: boolean;
	effectiveTime: string;
}

export interface ReminderReplyContext {
	replyToMessageId?: string | null;
	replyToMessageText?: string | null;
	linkedReminders?: ReminderEntity[];
}
