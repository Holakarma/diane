import { Injectable, Logger } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { sleep } from "@/shared";
import { REMINDER_POLL_BATCH_SIZE, REMINDER_SAME_CHAT_PACING_MS } from "../../constants";
import { REMINDER_EVENTS, ReminderDueEvent, ReminderRepository } from "../../domain";
import { DispatchDueRemindersOptions } from "../dto";

@Injectable()
export class DispatchDueRemindersUseCase {
	private readonly logger = new Logger(DispatchDueRemindersUseCase.name);

	constructor(
		private readonly reminderRepository: ReminderRepository,
		private readonly eventEmitter: EventEmitter2,
	) {}

	async execute(options: DispatchDueRemindersOptions = {}): Promise<number> {
		const now = options.now ?? new Date();
		const batchSize = options.batchSize ?? REMINDER_POLL_BATCH_SIZE;
		const sameChatPacingMs = options.sameChatPacingMs ?? REMINDER_SAME_CHAT_PACING_MS;
		const wait = options.sleepFn ?? sleep;

		if (this.eventEmitter.listenerCount(REMINDER_EVENTS.DUE) === 0) {
			this.logger.warn(
				`Skipping due reminder dispatch: no listeners registered for "${REMINDER_EVENTS.DUE}".`,
			);
			return 0;
		}

		const dueReminders = await this.reminderRepository.claimDueReminders(now, batchSize);
		const lastSentByChat = new Map<string, number>();

		for (const reminder of dueReminders) {
			if (sameChatPacingMs > 0) {
				const lastSentAt = lastSentByChat.get(reminder.chatId);
				if (lastSentAt !== undefined) {
					const elapsed = Date.now() - lastSentAt;
					if (elapsed < sameChatPacingMs) {
						await wait(sameChatPacingMs - elapsed);
					}
				}
			}

			try {
				await this.eventEmitter.emitAsync(
					REMINDER_EVENTS.DUE,
					new ReminderDueEvent(
						reminder.id,
						reminder.chatId,
						reminder.text,
						reminder.remindAt,
						reminder.hasTime,
						reminder.userTimezone,
						reminder.attempts + 1,
						reminder.recurrence,
					),
				);
			} catch (error) {
				const message = error instanceof Error ? error.message : String(error);
				this.logger.error(
					`Unexpected error while dispatching reminder ${reminder.id}: ${message}`,
				);
			} finally {
				lastSentByChat.set(reminder.chatId, Date.now());
			}
		}

		return dueReminders.length;
	}
}
