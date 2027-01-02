import { DueReminderEntity, ReminderEntity, ReminderRecurrence } from "../entities";

export interface CreateReminderRecord {
	userId: string;
	chatId: string;
	text: string;
	remindAt: Date;
	hasTime: boolean;
	recurrence?: ReminderRecurrence | null;
}

export interface UpdateReminderRecord {
	reminderId: string;
	userId: string;
	text: string;
	remindAt: Date;
	hasTime: boolean;
	recurrence: ReminderRecurrence | null;
}

export interface RescheduleRecurringReminderRecord {
	reminderId: string;
	nextRemindAt: Date;
	sentAt: Date;
}

export interface ScheduleReminderRetryRecord {
	reminderId: string;
	attempts: number;
	nextAttemptAt: Date;
	error: string;
}

export interface MarkReminderFailedRecord {
	reminderId: string;
	attempts: number;
	error: string;
}

export abstract class ReminderRepository {
	abstract findById(reminderId: string): Promise<ReminderEntity | null>;
	abstract findByIdWithTimezone(reminderId: string): Promise<DueReminderEntity | null>;
	abstract create(data: CreateReminderRecord): Promise<ReminderEntity>;
	abstract updatePending(data: UpdateReminderRecord): Promise<ReminderEntity | null>;
	abstract linkMessage(
		userId: string,
		chatId: string,
		messageId: string,
		reminderIds: string[],
	): Promise<void>;
	abstract findByMessage(
		userId: string,
		chatId: string,
		messageId: string,
	): Promise<ReminderEntity[]>;
	abstract listPending(userId: string): Promise<ReminderEntity[]>;
	abstract listFailed(userId: string, limit: number): Promise<ReminderEntity[]>;
	abstract cancelPending(userId: string, reminderId: string): Promise<boolean>;
	abstract retryFailedForUser(userId: string, now: Date): Promise<number>;
	abstract claimDueReminders(now: Date, batchSize: number): Promise<DueReminderEntity[]>;
	abstract markSent(reminderId: string, sentAt: Date): Promise<void>;
	abstract rescheduleNextOccurrence(data: RescheduleRecurringReminderRecord): Promise<boolean>;
	abstract scheduleRetry(data: ScheduleReminderRetryRecord): Promise<void>;
	abstract markFailed(data: MarkReminderFailedRecord): Promise<void>;
	abstract recoverStuckProcessing(leaseExpiredBefore: Date): Promise<number>;
}
