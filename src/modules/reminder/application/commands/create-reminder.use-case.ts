import { Injectable } from "@nestjs/common";
import { normalizeTimeZone } from "@/shared";
import {
	DEFAULT_REMINDER_TIME,
	REMINDER_MAX_TEXT_LENGTH,
	REMINDER_PAST_TOLERANCE_MS,
} from "../../constants";
import { ReminderEntity, ReminderRepository } from "../../domain";
import { computeFirstOccurrenceUtc, normalizeRecurrence, resolveRemindAtUtc } from "../../utils";
import { CreateReminderInput } from "../dto";

@Injectable()
export class CreateReminderUseCase {
	constructor(private readonly reminderRepository: ReminderRepository) {}

	async execute(input: CreateReminderInput): Promise<ReminderEntity> {
		const trimmedText = input.text.trim();
		if (!trimmedText) {
			throw new Error("Текст напоминания не может быть пустым.");
		}

		if (trimmedText.length > REMINDER_MAX_TEXT_LENGTH) {
			throw new Error(
				`Текст напоминания слишком длинный (${trimmedText.length} символов). Максимум — ${REMINDER_MAX_TEXT_LENGTH} символов.`,
			);
		}

		const timezone = normalizeTimeZone(input.timezone);
		const now = input.now ?? new Date();

		if (input.recurrence) {
			const recurrence = normalizeRecurrence(input.recurrence, {
				startDate: input.date,
				time: input.time,
				timeZone: timezone,
				now,
			});
			const remindAt = computeFirstOccurrenceUtc(recurrence, {
				startDate: input.date,
				timeZone: timezone,
				now,
			});

			return this.reminderRepository.create({
				userId: input.userId,
				chatId: input.chatId,
				text: trimmedText,
				remindAt,
				hasTime: Boolean(input.time?.trim()),
				recurrence,
			});
		}

		const dateStr = input.date?.trim() ?? "";
		const { remindAt, hasTime } = resolveRemindAtUtc(
			dateStr,
			input.time,
			timezone,
			DEFAULT_REMINDER_TIME,
		);

		if (remindAt.getTime() < now.getTime() - REMINDER_PAST_TOLERANCE_MS) {
			if (!hasTime) {
				throw new Error(
					`Время по умолчанию (${DEFAULT_REMINDER_TIME}) для даты ${dateStr} уже прошло. Уточните конкретное время.`,
				);
			}
			throw new Error(
				`Указанное время (${dateStr} ${input.time}) уже в прошлом. Укажите будущую дату или время.`,
			);
		}

		return this.reminderRepository.create({
			userId: input.userId,
			chatId: input.chatId,
			text: trimmedText,
			remindAt,
			hasTime,
			recurrence: null,
		});
	}
}
