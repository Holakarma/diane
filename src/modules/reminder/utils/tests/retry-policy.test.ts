import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import { REMINDER_MIN_RATE_LIMIT_DELAY_MS, REMINDER_RETRY_BACKOFF_MS } from "../../constants";
import { computeReminderFailureDecision } from "../retry-policy";

describe("computeReminderFailureDecision", () => {
	const now = new Date("2027-01-01T12:00:00.000Z");

	it("schedules 5 exponential retries (30s -> 2m -> 5m -> 15m -> 30m)", () => {
		const expectedDelaysMs = [30_000, 120_000, 300_000, 900_000, 1_800_000];
		assert.deepEqual([...REMINDER_RETRY_BACKOFF_MS], expectedDelaysMs);

		let totalWaitMs = 0;
		for (let attempt = 0; attempt < expectedDelaysMs.length; attempt++) {
			const decision = computeReminderFailureDecision({
				currentAttempts: attempt,
				retryable: true,
				now,
			});

			assert.equal(decision.shouldRetry, true);
			if (decision.shouldRetry) {
				assert.equal(decision.nextAttempts, attempt + 1);
				const delay = decision.nextAttemptAt.getTime() - now.getTime();
				assert.equal(delay, expectedDelaysMs[attempt]);
				totalWaitMs += delay;
			}
		}

		assert.equal(totalWaitMs, 3_150_000);
	});

	it("stops retrying and marks FAILED after all 5 retry attempts are exhausted", () => {
		const exhausted = computeReminderFailureDecision({
			currentAttempts: 5,
			retryable: true,
			now,
		});
		assert.deepEqual(exhausted, { shouldRetry: false, nextAttempts: 6 });

		const beyondMax = computeReminderFailureDecision({
			currentAttempts: 10,
			retryable: true,
			now,
		});
		assert.deepEqual(beyondMax, { shouldRetry: false, nextAttempts: 11 });
	});

	it("immediately stops retrying for permanent (non-retryable) errors on first attempt", () => {
		const decision = computeReminderFailureDecision({
			currentAttempts: 0,
			retryable: false,
			now,
		});
		assert.deepEqual(decision, { shouldRetry: false, nextAttempts: 1 });
	});

	it("respects Telegram 429 retryAfterMs and enforces minimum rate-limit floor", () => {
		const customRetryAfter = computeReminderFailureDecision({
			currentAttempts: 0,
			retryable: true,
			retryAfterMs: 42_000,
			now,
		});
		assert.equal(customRetryAfter.shouldRetry, true);
		if (customRetryAfter.shouldRetry) {
			assert.equal(customRetryAfter.nextAttemptAt.getTime() - now.getTime(), 42_000);
		}

		const tinyRetryAfter = computeReminderFailureDecision({
			currentAttempts: 0,
			retryable: true,
			retryAfterMs: 1_000,
			now,
		});
		assert.equal(tinyRetryAfter.shouldRetry, true);
		if (tinyRetryAfter.shouldRetry) {
			assert.equal(
				tinyRetryAfter.nextAttemptAt.getTime() - now.getTime(),
				REMINDER_MIN_RATE_LIMIT_DELAY_MS,
			);
		}
	});

	it("does not retry even with retryAfterMs once retries are exhausted", () => {
		const decision = computeReminderFailureDecision({
			currentAttempts: 5,
			retryable: true,
			retryAfterMs: 10_000,
			now,
		});
		assert.deepEqual(decision, { shouldRetry: false, nextAttempts: 6 });
	});
});
