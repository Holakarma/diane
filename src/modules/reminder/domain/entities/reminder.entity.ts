export type ReminderStatus = "PENDING" | "PROCESSING" | "SENT" | "FAILED" | "CANCELLED";

export interface ReminderEntity {
	id: string;
	userId: string;
	chatId: string;
	text: string;
	remindAt: Date;
	nextAttemptAt: Date;
	hasTime: boolean;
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
