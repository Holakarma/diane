import { Injectable } from "@nestjs/common";
import { ReminderRepository } from "../../domain";

@Injectable()
export class LinkReminderMessageUseCase {
	constructor(private readonly reminderRepository: ReminderRepository) {}

	execute(
		userId: string,
		chatId: string,
		messageId: string,
		reminderIds: string[],
	): Promise<void> {
		return this.reminderRepository.linkMessage(userId, chatId, messageId, reminderIds);
	}
}
