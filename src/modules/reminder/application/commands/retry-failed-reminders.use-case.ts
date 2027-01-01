import { Injectable } from "@nestjs/common";
import { ReminderRepository } from "../../domain";

@Injectable()
export class RetryFailedRemindersUseCase {
	constructor(private readonly reminderRepository: ReminderRepository) {}

	execute(userId: string, now: Date = new Date()): Promise<number> {
		return this.reminderRepository.retryFailedForUser(userId, now);
	}
}
