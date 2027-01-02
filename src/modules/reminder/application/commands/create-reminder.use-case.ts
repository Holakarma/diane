import { Injectable } from "@nestjs/common";
import { normalizeTimeZone } from "@/shared";
import { ReminderEntity, ReminderRepository } from "../../domain";
import {
	resolveOneTimeSchedule,
	resolveRecurringSchedule,
	validateReminderText,
} from "../../utils";
import { CreateReminderInput } from "../dto";

@Injectable()
export class CreateReminderUseCase {
	constructor(private readonly reminderRepository: ReminderRepository) {}

	async execute(input: CreateReminderInput): Promise<ReminderEntity> {
		const trimmedText = validateReminderText(input.text);
		const timezone = normalizeTimeZone(input.timezone);
		const now = input.now ?? new Date();

		if (input.recurrence) {
			const { remindAt, hasTime, recurrence } = resolveRecurringSchedule(input.recurrence, {
				startDate: input.date,
				time: input.time,
				timezone,
				now,
			});

			return this.reminderRepository.create({
				userId: input.userId,
				chatId: input.chatId,
				text: trimmedText,
				remindAt,
				hasTime,
				recurrence,
			});
		}

		const { remindAt, hasTime } = resolveOneTimeSchedule(
			input.date ?? "",
			input.time,
			timezone,
			now,
		);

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
