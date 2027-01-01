import { Injectable } from "@nestjs/common";
import { ReminderEntity, ReminderRepository } from "../../domain";

@Injectable()
export class ListPendingRemindersUseCase {
	constructor(private readonly reminderRepository: ReminderRepository) {}

	execute(userId: string): Promise<ReminderEntity[]> {
		return this.reminderRepository.listPending(userId);
	}
}
