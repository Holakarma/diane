import { Injectable } from "@nestjs/common";
import { normalizeTimeZone } from "@/shared";
import {
	DEFAULT_REMINDER_TIME,
	REMINDER_MAX_TEXT_LENGTH,
	REMINDER_PAST_TOLERANCE_MS,
} from "../../constants";
import { ReminderEntity, ReminderRepository } from "../../domain";
import { resolveRemindAtUtc } from "../../utils";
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

		return this.reminderRepository.create({
			userId: input.userId,
			chatId: input.chatId,
			text: trimmedText,
			remindAt,
			hasTime,
		});
	}
}
