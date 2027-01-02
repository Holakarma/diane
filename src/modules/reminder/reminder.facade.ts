import { Injectable } from "@nestjs/common";
import {
	CancelReminderUseCase,
	CreateReminderInput,
	CreateReminderUseCase,
	FindRemindersByMessageUseCase,
	LinkReminderMessageUseCase,
	ListFailedRemindersUseCase,
	ListPendingRemindersUseCase,
	ProcessReminderMessageOptions,
	ProcessReminderMessageUseCase,
	ReminderAssistantReply,
	ReminderUserContext,
	RetryFailedRemindersUseCase,
	UpdateReminderInput,
	UpdateReminderUseCase,
} from "./application";
import { ReminderEntity } from "./domain";

@Injectable()
export class ReminderFacade {
	constructor(
		private readonly createReminderUseCase: CreateReminderUseCase,
		private readonly updateReminderUseCase: UpdateReminderUseCase,
		private readonly listPendingRemindersUseCase: ListPendingRemindersUseCase,
		private readonly listFailedRemindersUseCase: ListFailedRemindersUseCase,
		private readonly cancelReminderUseCase: CancelReminderUseCase,
		private readonly retryFailedRemindersUseCase: RetryFailedRemindersUseCase,
		private readonly linkReminderMessageUseCase: LinkReminderMessageUseCase,
		private readonly findRemindersByMessageUseCase: FindRemindersByMessageUseCase,
		private readonly processReminderMessageUseCase: ProcessReminderMessageUseCase,
	) {}

	create(input: CreateReminderInput): Promise<ReminderEntity> {
		return this.createReminderUseCase.execute(input);
	}

	update(input: UpdateReminderInput): Promise<ReminderEntity | null> {
		return this.updateReminderUseCase.execute(input);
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

	linkMessage(
		userId: string,
		chatId: string,
		messageId: string,
		reminderIds: string[],
	): Promise<void> {
		return this.linkReminderMessageUseCase.execute(userId, chatId, messageId, reminderIds);
	}

	findByMessage(userId: string, chatId: string, messageId: string): Promise<ReminderEntity[]> {
		return this.findRemindersByMessageUseCase.execute(userId, chatId, messageId);
	}

	processMessage(
		user: ReminderUserContext,
		chatId: string,
		message: string,
		options?: ProcessReminderMessageOptions,
	): Promise<ReminderAssistantReply> {
		return this.processReminderMessageUseCase.execute(user, chatId, message, options);
	}
}
