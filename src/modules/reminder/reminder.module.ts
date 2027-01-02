import { Module } from "@nestjs/common";
import { GeminiModule } from "@/modules/gemini";
import {
	CancelReminderUseCase,
	CreateReminderUseCase,
	DispatchDueRemindersUseCase,
	FindRemindersByMessageUseCase,
	LinkReminderMessageUseCase,
	ListFailedRemindersUseCase,
	ListPendingRemindersUseCase,
	MarkReminderSentUseCase,
	ProcessReminderMessageUseCase,
	RecordReminderDeliveryFailureUseCase,
	RecoverStuckRemindersUseCase,
	RetryFailedRemindersUseCase,
	UpdateReminderUseCase,
} from "./application";
import { ReminderRepository } from "./domain";
import {
	PrismaReminderRepository,
	ReminderDeliveryResultListener,
	ReminderScheduler,
} from "./infrastructure";
import { ReminderFacade } from "./reminder.facade";

@Module({
	imports: [GeminiModule],
	providers: [
		{ provide: ReminderRepository, useClass: PrismaReminderRepository },
		CreateReminderUseCase,
		UpdateReminderUseCase,
		ListPendingRemindersUseCase,
		ListFailedRemindersUseCase,
		CancelReminderUseCase,
		RetryFailedRemindersUseCase,
		LinkReminderMessageUseCase,
		FindRemindersByMessageUseCase,
		MarkReminderSentUseCase,
		RecordReminderDeliveryFailureUseCase,
		RecoverStuckRemindersUseCase,
		DispatchDueRemindersUseCase,
		ProcessReminderMessageUseCase,
		ReminderDeliveryResultListener,
		ReminderScheduler,
		ReminderFacade,
	],
	exports: [ReminderFacade],
})
export class ReminderModule {}
