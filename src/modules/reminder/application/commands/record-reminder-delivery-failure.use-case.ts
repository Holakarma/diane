import { Injectable } from "@nestjs/common";
import { REMINDER_ERROR_MAX_LENGTH } from "../../constants";
import { ReminderRepository } from "../../domain";
import { computeReminderFailureDecision } from "../../utils";
import { RecordReminderFailureInput, RecordReminderFailureResult } from "../dto";

@Injectable()
export class RecordReminderDeliveryFailureUseCase {
	constructor(private readonly reminderRepository: ReminderRepository) {}

	async execute(input: RecordReminderFailureInput): Promise<RecordReminderFailureResult> {
		const existing = await this.reminderRepository.findById(input.reminderId);
		if (!existing) {
			return { status: "NOT_FOUND", attempts: 0, nextAttemptAt: null };
		}

		const now = input.now ?? new Date();
		const sanitizedError = input.reason.slice(0, REMINDER_ERROR_MAX_LENGTH);
		const decision = computeReminderFailureDecision({
			currentAttempts: existing.attempts,
			retryable: input.retryable,
			retryAfterMs: input.retryAfterMs,
			now,
		});

		if (decision.shouldRetry) {
			await this.reminderRepository.scheduleRetry({
				reminderId: input.reminderId,
				attempts: decision.nextAttempts,
				nextAttemptAt: decision.nextAttemptAt,
				error: sanitizedError,
			});

			return {
				status: "PENDING",
				attempts: decision.nextAttempts,
				nextAttemptAt: decision.nextAttemptAt,
			};
		}

		await this.reminderRepository.markFailed({
			reminderId: input.reminderId,
			attempts: decision.nextAttempts,
			error: sanitizedError,
		});

		return { status: "FAILED", attempts: decision.nextAttempts, nextAttemptAt: null };
	}
}
