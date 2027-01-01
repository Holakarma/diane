import { REMINDER_MIN_RATE_LIMIT_DELAY_MS, REMINDER_RETRY_BACKOFF_MS } from "../constants";

export interface ReminderFailureDecisionInput {
	currentAttempts: number;
	retryable: boolean;
	retryAfterMs?: number;
	now: Date;
}

export type ReminderFailureDecision =
	| { shouldRetry: true; nextAttempts: number; nextAttemptAt: Date }
	| { shouldRetry: false; nextAttempts: number };

export const computeReminderFailureDecision = (
	input: ReminderFailureDecisionInput,
): ReminderFailureDecision => {
	const nextAttempts = input.currentAttempts + 1;
	const backoffMs = REMINDER_RETRY_BACKOFF_MS[input.currentAttempts];

	if (!input.retryable || backoffMs === undefined) {
		return { shouldRetry: false, nextAttempts };
	}

	const delayMs =
		input.retryAfterMs !== undefined
			? Math.max(input.retryAfterMs, REMINDER_MIN_RATE_LIMIT_DELAY_MS)
			: backoffMs;

	return {
		shouldRetry: true,
		nextAttempts,
		nextAttemptAt: new Date(input.now.getTime() + delayMs),
	};
};
