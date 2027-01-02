import { RecurrenceFrequency, ReminderEntity, ReminderReplyContext } from "../../domain";

export type ReminderScheduleMode = "ONE_TIME" | "RECURRING";

export interface CreateReminderRecurrenceInput {
	frequency: RecurrenceFrequency;
	interval?: number | null;
	daysOfWeek?: number[] | null;
	dayOfMonth?: number | null;
	month?: number | null;
}

export interface CreateReminderInput {
	userId: string;
	chatId: string;
	text: string;
	date?: string | null;
	time?: string | null;
	timezone?: string | null;
	recurrence?: CreateReminderRecurrenceInput | null;
	now?: Date;
}

export interface UpdateReminderInput {
	userId: string;
	reminderId: string;
	text?: string;
	mode?: ReminderScheduleMode;
	date?: string | null;
	time?: string | null;
	timezone?: string | null;
	recurrence?: CreateReminderRecurrenceInput | null;
	now?: Date;
}

export interface ReminderUserContext {
	id: string;
	timezone: string;
}

export interface ProcessReminderMessageOptions {
	now?: Date;
	replyContext?: ReminderReplyContext;
	activeReminders?: ReminderEntity[];
}

export interface ReminderAssistantReply {
	hasApiKey: boolean;
	text: string;
	affectedReminderIds: string[];
}

export interface RecordReminderFailureInput {
	reminderId: string;
	reason: string;
	retryable: boolean;
	retryAfterMs?: number;
	now?: Date;
}

export interface RecordReminderFailureResult {
	status: "PENDING" | "FAILED" | "NOT_FOUND";
	attempts: number;
	nextAttemptAt: Date | null;
}

export interface DispatchDueRemindersOptions {
	now?: Date;
	batchSize?: number;
	sameChatPacingMs?: number;
	sleepFn?: (ms: number) => Promise<void>;
}
