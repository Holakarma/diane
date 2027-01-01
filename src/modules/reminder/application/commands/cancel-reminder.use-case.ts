import { Injectable } from "@nestjs/common";
import { ReminderRepository } from "../../domain";

@Injectable()
export class CancelReminderUseCase {
	constructor(private readonly reminderRepository: ReminderRepository) {}

	execute(userId: string, reminderId: string): Promise<boolean> {
		return this.reminderRepository.cancelPending(userId, reminderId);
	}
}
