import { Injectable } from "@nestjs/common";
import { REMINDER_PROCESSING_LEASE_MS } from "../../constants";
import { ReminderRepository } from "../../domain";

@Injectable()
export class RecoverStuckRemindersUseCase {
	constructor(private readonly reminderRepository: ReminderRepository) {}

	execute(
		now: Date = new Date(),
		leaseMs: number = REMINDER_PROCESSING_LEASE_MS,
	): Promise<number> {
		const leaseExpiredBefore = new Date(now.getTime() - leaseMs);
		return this.reminderRepository.recoverStuckProcessing(leaseExpiredBefore);
	}
}
