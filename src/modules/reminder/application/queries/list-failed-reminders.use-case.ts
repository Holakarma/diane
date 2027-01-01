import { Injectable } from "@nestjs/common";
import { REMINDER_FAILED_LIST_LIMIT } from "../../constants";
import { ReminderEntity, ReminderRepository } from "../../domain";

@Injectable()
export class ListFailedRemindersUseCase {
	constructor(private readonly reminderRepository: ReminderRepository) {}

	execute(userId: string, limit: number = REMINDER_FAILED_LIST_LIMIT): Promise<ReminderEntity[]> {
		return this.reminderRepository.listFailed(userId, limit);
	}
}
