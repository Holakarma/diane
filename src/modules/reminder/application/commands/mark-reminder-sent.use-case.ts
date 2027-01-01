import { Injectable } from "@nestjs/common";
import { ReminderRepository } from "../../domain";
import { computeNextOccurrenceUtc } from "../../utils";

@Injectable()
export class MarkReminderSentUseCase {
	constructor(private readonly reminderRepository: ReminderRepository) {}

	async execute(reminderId: string, sentAt: Date = new Date()): Promise<void> {
		const reminder = await this.reminderRepository.findByIdWithTimezone(reminderId);
		if (!reminder) {
			return;
		}

		if (!reminder.recurrence) {
			await this.reminderRepository.markSent(reminderId, sentAt);
			return;
		}

		if (reminder.status !== "PROCESSING") {
			return;
		}

		const nextRemindAt = computeNextOccurrenceUtc(
			reminder.recurrence,
			reminder.remindAt,
			sentAt,
			reminder.userTimezone,
		);

		await this.reminderRepository.rescheduleNextOccurrence({
			reminderId,
			nextRemindAt,
			sentAt,
		});
	}
}
