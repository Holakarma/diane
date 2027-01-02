import { Injectable } from "@nestjs/common";
import { PrismaService } from "@/infrastructure";
import {
	Prisma,
	RecurrenceFrequency as PrismaRecurrenceFrequency,
	ReminderStatus as PrismaReminderStatus,
	Reminder,
} from "../../../../../generated/prisma/client";
import { DEFAULT_REMINDER_TIME } from "../../constants";
import {
	CreateReminderRecord,
	DueReminderEntity,
	MarkReminderFailedRecord,
	RecurrenceFrequency,
	ReminderEntity,
	ReminderRecurrence,
	ReminderRepository,
	ReminderStatus,
	RescheduleRecurringReminderRecord,
	ScheduleReminderRetryRecord,
	UpdateReminderRecord,
} from "../../domain";

interface RecurrenceColumns {
	recurrenceFrequency: RecurrenceFrequency | null;
	recurrenceInterval: number | null;
	recurrenceDaysOfWeek: number[] | null;
	recurrenceDayOfMonth: number | null;
	recurrenceMonth: number | null;
	recurrenceTime: string | null;
}

const buildRecurrenceColumns = (recurrence: ReminderRecurrence | null) => ({
	recurrenceFrequency: recurrence ? (recurrence.frequency as PrismaRecurrenceFrequency) : null,
	recurrenceInterval: recurrence ? recurrence.interval : null,
	recurrenceDaysOfWeek: recurrence ? recurrence.daysOfWeek : [],
	recurrenceDayOfMonth: recurrence ? recurrence.dayOfMonth : null,
	recurrenceMonth: recurrence ? recurrence.month : null,
	recurrenceTime: recurrence ? recurrence.time : null,
});

interface ClaimedReminderRow extends RecurrenceColumns {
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
	userTimezone: string;
}

const mapRecurrence = (columns: RecurrenceColumns): ReminderRecurrence | null => {
	if (!columns.recurrenceFrequency) {
		return null;
	}

	return {
		frequency: columns.recurrenceFrequency,
		interval: columns.recurrenceInterval ?? 1,
		daysOfWeek: columns.recurrenceDaysOfWeek ?? [],
		dayOfMonth: columns.recurrenceDayOfMonth ?? null,
		month: columns.recurrenceMonth ?? null,
		time: columns.recurrenceTime ?? DEFAULT_REMINDER_TIME,
	};
};

@Injectable()
export class PrismaReminderRepository extends ReminderRepository {
	constructor(private readonly prisma: PrismaService) {
		super();
	}

	async findById(reminderId: string): Promise<ReminderEntity | null> {
		const record = await this.prisma.reminder.findUnique({ where: { id: reminderId } });
		return record ? this.toEntity(record) : null;
	}

	async findByIdWithTimezone(reminderId: string): Promise<DueReminderEntity | null> {
		const record = await this.prisma.reminder.findUnique({
			where: { id: reminderId },
			include: { user: { select: { timezone: true } } },
		});
		if (!record) {
			return null;
		}
		return { ...this.toEntity(record), userTimezone: record.user.timezone };
	}

	async create(data: CreateReminderRecord): Promise<ReminderEntity> {
		const record = await this.prisma.reminder.create({
			data: {
				userId: data.userId,
				chatId: data.chatId,
				text: data.text,
				remindAt: data.remindAt,
				nextAttemptAt: data.remindAt,
				hasTime: data.hasTime,
				...buildRecurrenceColumns(data.recurrence ?? null),
				status: PrismaReminderStatus.PENDING,
				attempts: 0,
				lockedAt: null,
			},
		});

		return this.toEntity(record);
	}

	async updatePending(data: UpdateReminderRecord): Promise<ReminderEntity | null> {
		const records = await this.prisma.reminder.updateManyAndReturn({
			where: {
				id: data.reminderId,
				userId: data.userId,
				status: PrismaReminderStatus.PENDING,
			},
			data: {
				text: data.text,
				remindAt: data.remindAt,
				nextAttemptAt: data.remindAt,
				hasTime: data.hasTime,
				...buildRecurrenceColumns(data.recurrence),
				attempts: 0,
				lockedAt: null,
				error: null,
			},
		});

		const updated = records[0];
		return updated ? this.toEntity(updated) : null;
	}

	async linkMessage(
		userId: string,
		chatId: string,
		messageId: string,
		reminderIds: string[],
	): Promise<void> {
		const uniqueIds = Array.from(new Set(reminderIds));
		if (uniqueIds.length === 0) {
			return;
		}

		const ownedReminders = await this.prisma.reminder.findMany({
			where: { id: { in: uniqueIds }, userId, chatId },
			select: { id: true },
		});
		if (ownedReminders.length === 0) {
			return;
		}

		await this.prisma.reminderMessage.createMany({
			data: ownedReminders.map(({ id }) => ({ reminderId: id, userId, chatId, messageId })),
			skipDuplicates: true,
		});
	}

	async findByMessage(
		userId: string,
		chatId: string,
		messageId: string,
	): Promise<ReminderEntity[]> {
		const links = await this.prisma.reminderMessage.findMany({
			where: { userId, chatId, messageId },
			include: { reminder: true },
			orderBy: { createdAt: "asc" },
		});

		return links.map((link) => this.toEntity(link.reminder));
	}

	async listPending(userId: string): Promise<ReminderEntity[]> {
		const records = await this.prisma.reminder.findMany({
			where: { userId, status: PrismaReminderStatus.PENDING },
			orderBy: { remindAt: "asc" },
		});

		return records.map((record) => this.toEntity(record));
	}

	async listFailed(userId: string, limit: number): Promise<ReminderEntity[]> {
		const records = await this.prisma.reminder.findMany({
			where: { userId, status: PrismaReminderStatus.FAILED },
			orderBy: { updatedAt: "desc" },
			take: limit,
		});

		return records.map((record) => this.toEntity(record));
	}

	async cancelPending(userId: string, reminderId: string): Promise<boolean> {
		const result = await this.prisma.reminder.updateMany({
			where: { id: reminderId, userId, status: PrismaReminderStatus.PENDING },
			data: { status: PrismaReminderStatus.CANCELLED, lockedAt: null },
		});

		return result.count > 0;
	}

	async retryFailedForUser(userId: string, now: Date): Promise<number> {
		const result = await this.prisma.reminder.updateMany({
			where: { userId, status: PrismaReminderStatus.FAILED },
			data: {
				status: PrismaReminderStatus.PENDING,
				attempts: 0,
				nextAttemptAt: now,
				lockedAt: null,
				error: null,
			},
		});

		return result.count;
	}

	async claimDueReminders(now: Date, batchSize: number): Promise<DueReminderEntity[]> {
		const rows = await this.prisma.$queryRaw<ClaimedReminderRow[]>(Prisma.sql`
			WITH claimed AS (
				SELECT r.id
				FROM reminders r
				WHERE r.status = 'PENDING'::"ReminderStatus"
					AND r.next_attempt_at <= ${now}
				ORDER BY r.next_attempt_at ASC, r.created_at ASC
				FOR UPDATE SKIP LOCKED
				LIMIT ${batchSize}
			),
			updated AS (
				UPDATE reminders r
				SET status = 'PROCESSING'::"ReminderStatus",
					locked_at = ${now},
					updated_at = ${now}
				FROM claimed c
				WHERE r.id = c.id
				RETURNING r.*
			)
			SELECT
				u_rem.id,
				u_rem.user_id AS "userId",
				u_rem.chat_id AS "chatId",
				u_rem.text,
				u_rem.remind_at AS "remindAt",
				u_rem.next_attempt_at AS "nextAttemptAt",
				u_rem.has_time AS "hasTime",
				u_rem.recurrence_frequency::text AS "recurrenceFrequency",
				u_rem.recurrence_interval AS "recurrenceInterval",
				u_rem.recurrence_days_of_week AS "recurrenceDaysOfWeek",
				u_rem.recurrence_day_of_month AS "recurrenceDayOfMonth",
				u_rem.recurrence_month AS "recurrenceMonth",
				u_rem.recurrence_time AS "recurrenceTime",
				u_rem.status::text AS "status",
				u_rem.attempts,
				u_rem.locked_at AS "lockedAt",
				u_rem.error,
				u_rem.sent_at AS "sentAt",
				u_rem.created_at AS "createdAt",
				u_rem.updated_at AS "updatedAt",
				usr.timezone AS "userTimezone"
			FROM updated u_rem
			INNER JOIN users usr ON usr.id = u_rem.user_id
			ORDER BY u_rem.next_attempt_at ASC, u_rem.created_at ASC
		`);

		return rows.map((row) => ({
			id: row.id,
			userId: row.userId,
			chatId: row.chatId,
			text: row.text,
			remindAt: new Date(row.remindAt),
			nextAttemptAt: new Date(row.nextAttemptAt),
			hasTime: row.hasTime,
			recurrence: mapRecurrence(row),
			status: row.status,
			attempts: Number(row.attempts),
			lockedAt: row.lockedAt ? new Date(row.lockedAt) : null,
			error: row.error,
			sentAt: row.sentAt ? new Date(row.sentAt) : null,
			createdAt: new Date(row.createdAt),
			updatedAt: new Date(row.updatedAt),
			userTimezone: row.userTimezone,
		}));
	}

	async markSent(reminderId: string, sentAt: Date): Promise<void> {
		await this.prisma.reminder.update({
			where: { id: reminderId },
			data: { status: PrismaReminderStatus.SENT, sentAt, lockedAt: null, error: null },
		});
	}

	async rescheduleNextOccurrence(data: RescheduleRecurringReminderRecord): Promise<boolean> {
		const result = await this.prisma.reminder.updateMany({
			where: {
				id: data.reminderId,
				status: PrismaReminderStatus.PROCESSING,
				recurrenceFrequency: { not: null },
			},
			data: {
				status: PrismaReminderStatus.PENDING,
				remindAt: data.nextRemindAt,
				nextAttemptAt: data.nextRemindAt,
				sentAt: data.sentAt,
				attempts: 0,
				lockedAt: null,
				error: null,
			},
		});

		return result.count > 0;
	}

	async scheduleRetry(data: ScheduleReminderRetryRecord): Promise<void> {
		await this.prisma.reminder.update({
			where: { id: data.reminderId },
			data: {
				status: PrismaReminderStatus.PENDING,
				attempts: data.attempts,
				nextAttemptAt: data.nextAttemptAt,
				lockedAt: null,
				error: data.error,
			},
		});
	}

	async markFailed(data: MarkReminderFailedRecord): Promise<void> {
		await this.prisma.reminder.update({
			where: { id: data.reminderId },
			data: {
				status: PrismaReminderStatus.FAILED,
				attempts: data.attempts,
				lockedAt: null,
				error: data.error,
			},
		});
	}

	async recoverStuckProcessing(leaseExpiredBefore: Date): Promise<number> {
		const result = await this.prisma.reminder.updateMany({
			where: {
				status: PrismaReminderStatus.PROCESSING,
				OR: [
					{ lockedAt: { lt: leaseExpiredBefore } },
					{ lockedAt: null, updatedAt: { lt: leaseExpiredBefore } },
				],
			},
			data: { status: PrismaReminderStatus.PENDING, lockedAt: null },
		});

		return result.count;
	}

	private toEntity(record: Reminder): ReminderEntity {
		return {
			id: record.id,
			userId: record.userId,
			chatId: record.chatId,
			text: record.text,
			remindAt: record.remindAt,
			nextAttemptAt: record.nextAttemptAt,
			hasTime: record.hasTime,
			recurrence: mapRecurrence(record),
			status: record.status,
			attempts: record.attempts,
			lockedAt: record.lockedAt,
			error: record.error,
			sentAt: record.sentAt,
			createdAt: record.createdAt,
			updatedAt: record.updatedAt,
		};
	}
}
