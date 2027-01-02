import { Injectable } from "@nestjs/common";
import { ReminderEntity, ReminderRepository } from "../../domain";

@Injectable()
export class FindRemindersByMessageUseCase {
	constructor(private readonly reminderRepository: ReminderRepository) {}

	execute(userId: string, chatId: string, messageId: string): Promise<ReminderEntity[]> {
		return this.reminderRepository.findByMessage(userId, chatId, messageId);
	}
}
