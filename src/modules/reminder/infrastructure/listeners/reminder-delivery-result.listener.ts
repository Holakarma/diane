import { Injectable, Logger } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import { MarkReminderSentUseCase, RecordReminderDeliveryFailureUseCase } from "../../application";
import { REMINDER_EVENTS, ReminderDeliveredEvent, ReminderDeliveryFailedEvent } from "../../domain";

@Injectable()
export class ReminderDeliveryResultListener {
	private readonly logger = new Logger(ReminderDeliveryResultListener.name);

	constructor(
		private readonly markReminderSentUseCase: MarkReminderSentUseCase,
		private readonly recordReminderDeliveryFailureUseCase: RecordReminderDeliveryFailureUseCase,
	) {}

	@OnEvent(REMINDER_EVENTS.DELIVERED)
	async handleDelivered(event: ReminderDeliveredEvent): Promise<void> {
		try {
			await this.markReminderSentUseCase.execute(event.reminderId);
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			this.logger.error(
				`Failed to mark reminder ${event.reminderId} as SENT in database: ${message}`,
			);
		}
	}

	@OnEvent(REMINDER_EVENTS.DELIVERY_FAILED)
	async handleDeliveryFailed(event: ReminderDeliveryFailedEvent): Promise<void> {
		try {
			const result = await this.recordReminderDeliveryFailureUseCase.execute({
				reminderId: event.reminderId,
				reason: event.reason,
				retryable: event.retryable,
				retryAfterMs: event.retryAfterMs,
			});

			if (result.status === "PENDING" && result.nextAttemptAt) {
				this.logger.warn(
					`Reminder ${event.reminderId} scheduled for retry #${result.attempts} at ${result.nextAttemptAt.toISOString()} (reason: ${event.reason})`,
				);
				return;
			}

			if (result.status === "FAILED") {
				this.logger.error(
					`Reminder ${event.reminderId} permanently FAILED after ${result.attempts} attempt(s) (retryable=${event.retryable}): ${event.reason}`,
				);
			}
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			this.logger.error(
				`Failed to record delivery failure for reminder ${event.reminderId}: ${message}`,
			);
		}
	}
}
