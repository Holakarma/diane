import { Injectable } from "@nestjs/common";
import {
	CancelReminderUseCase,
	CreateReminderInput,
	CreateReminderUseCase,
	ListFailedRemindersUseCase,
	ListPendingRemindersUseCase,
	ProcessReminderMessageUseCase,
	ReminderAssistantReply,
	ReminderUserContext,
	RetryFailedRemindersUseCase,
} from "./application";
import { ReminderEntity } from "./domain";

@Injectable()
export class ReminderFacade {
	constructor(
		private readonly createReminderUseCase: CreateReminderUseCase,
		private readonly listPendingRemindersUseCase: ListPendingRemindersUseCase,
		private readonly listFailedRemindersUseCase: ListFailedRemindersUseCase,
		private readonly cancelReminderUseCase: CancelReminderUseCase,
		private readonly retryFailedRemindersUseCase: RetryFailedRemindersUseCase,
		private readonly processReminderMessageUseCase: ProcessReminderMessageUseCase,
	) {}

	create(input: CreateReminderInput): Promise<ReminderEntity> {
		return this.createReminderUseCase.execute(input);
	}

	listPending(userId: string): Promise<ReminderEntity[]> {
		return this.listPendingRemindersUseCase.execute(userId);
	}

	listFailed(userId: string, limit?: number): Promise<ReminderEntity[]> {
		return this.listFailedRemindersUseCase.execute(userId, limit);
	}

	cancel(userId: string, reminderId: string): Promise<boolean> {
		return this.cancelReminderUseCase.execute(userId, reminderId);
	}

	retryFailed(userId: string): Promise<number> {
		return this.retryFailedRemindersUseCase.execute(userId);
	}

	processMessage(
		user: ReminderUserContext,
		chatId: string,
		message: string,
		now?: Date,
	): Promise<ReminderAssistantReply> {
		return this.processReminderMessageUseCase.execute(user, chatId, message, now);
	}
}
