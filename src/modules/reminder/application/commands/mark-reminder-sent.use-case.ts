import { Injectable } from "@nestjs/common";
import { ReminderRepository } from "../../domain";

@Injectable()
export class MarkReminderSentUseCase {
	constructor(private readonly reminderRepository: ReminderRepository) {}

	execute(reminderId: string, sentAt: Date = new Date()): Promise<void> {
		return this.reminderRepository.markSent(reminderId, sentAt);
	}
}
