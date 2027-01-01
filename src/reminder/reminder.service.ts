import { Injectable } from "@nestjs/common";
import { normalizeTimeZone } from "@/common";
import { PrismaService } from "@/prisma/prisma.service";
import { Reminder, ReminderStatus } from "../../generated/prisma/client";
import {
	DEFAULT_REMINDER_TIME,
	REMINDER_ERROR_MAX_LENGTH,
	REMINDER_PAST_TOLERANCE_MS,
	REMINDER_POLL_BATCH_SIZE,
} from "./constants";
import { CreateReminderInput, DueReminderWithUser } from "./types";
import { resolveRemindAtUtc } from "./utils";

@Injectable()
export class ReminderService {
	constructor(private readonly prisma: PrismaService) {}

	async create(input: CreateReminderInput): Promise<Reminder> {
		const trimmedText = input.text.trim();
		if (!trimmedText) {
			throw new Error("Текст напоминания не может быть пустым.");
		}

		const timezone = normalizeTimeZone(input.timezone);
		const { remindAt, hasTime } = resolveRemindAtUtc(
			input.date,
			input.time,
			timezone,
			DEFAULT_REMINDER_TIME,
		);

		const now = input.now ?? new Date();
		if (remindAt.getTime() < now.getTime() - REMINDER_PAST_TOLERANCE_MS) {
			if (!hasTime) {
				throw new Error(
					`Время по умолчанию (${DEFAULT_REMINDER_TIME}) для даты ${input.date} уже прошло. Уточните конкретное время.`,
				);
			}
			throw new Error(
				`Указанное время (${input.date} ${input.time}) уже в прошлом. Укажите будущую дату или время.`,
			);
		}

		return this.prisma.reminder.create({
			data: {
				userId: input.userId,
				chatId: input.chatId,
				text: trimmedText,
				remindAt,
				hasTime,
				status: ReminderStatus.PENDING,
			},
		});
	}

	async listPending(userId: string): Promise<Reminder[]> {
		return this.prisma.reminder.findMany({
			where: { userId, status: ReminderStatus.PENDING },
			orderBy: { remindAt: "asc" },
		});
	}

	async cancel(userId: string, reminderId: string): Promise<boolean> {
		const result = await this.prisma.reminder.updateMany({
			where: { id: reminderId, userId, status: ReminderStatus.PENDING },
			data: { status: ReminderStatus.CANCELLED },
		});

		return result.count > 0;
	}

	async claimDueReminders(
		now: Date = new Date(),
		batchSize: number = REMINDER_POLL_BATCH_SIZE,
	): Promise<DueReminderWithUser[]> {
		const candidates = await this.prisma.reminder.findMany({
			where: { status: ReminderStatus.PENDING, remindAt: { lte: now } },
			orderBy: { remindAt: "asc" },
			take: batchSize,
			include: { user: { select: { timezone: true, telegramId: true } } },
		});

		const claimed: DueReminderWithUser[] = [];
		for (const candidate of candidates) {
			const updated = await this.prisma.reminder.updateMany({
				where: { id: candidate.id, status: ReminderStatus.PENDING },
				data: { status: ReminderStatus.PROCESSING },
			});

			if (updated.count === 1) {
				claimed.push(candidate);
			}
		}

		return claimed;
	}

	async markSent(reminderId: string): Promise<void> {
		await this.prisma.reminder.update({
			where: { id: reminderId },
			data: { status: ReminderStatus.SENT, sentAt: new Date(), error: null },
		});
	}

	async markFailed(reminderId: string, reason: string): Promise<void> {
		await this.prisma.reminder.update({
			where: { id: reminderId },
			data: {
				status: ReminderStatus.FAILED,
				error: reason.slice(0, REMINDER_ERROR_MAX_LENGTH),
			},
		});
	}

	async recoverStuckProcessing(olderThan: Date): Promise<number> {
		const result = await this.prisma.reminder.updateMany({
			where: { status: ReminderStatus.PROCESSING, updatedAt: { lt: olderThan } },
			data: { status: ReminderStatus.PENDING },
		});

		return result.count;
	}
}
