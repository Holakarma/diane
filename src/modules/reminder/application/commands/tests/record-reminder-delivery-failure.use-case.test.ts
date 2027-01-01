import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import { REMINDER_ERROR_MAX_LENGTH, REMINDER_RETRY_BACKOFF_MS } from "../../../constants";
import {
	MarkReminderFailedRecord,
	ReminderEntity,
	ReminderRepository,
	ScheduleReminderRetryRecord,
} from "../../../domain";
import { RecordReminderDeliveryFailureUseCase } from "../record-reminder-delivery-failure.use-case";

const createMemoryStore = (initial: ReminderEntity | null) => {
	let current = initial ? { ...initial } : null;
	const scheduledRetries: ScheduleReminderRetryRecord[] = [];
	const markedFailures: MarkReminderFailedRecord[] = [];

	const repository = {
		findById: async (id: string) => (current && current.id === id ? { ...current } : null),
		scheduleRetry: async (data: ScheduleReminderRetryRecord) => {
			scheduledRetries.push(data);
			if (current) {
				current = {
					...current,
					status: "PENDING",
					attempts: data.attempts,
					nextAttemptAt: data.nextAttemptAt,
					lockedAt: null,
					error: data.error,
				};
			}
		},
		markFailed: async (data: MarkReminderFailedRecord) => {
			markedFailures.push(data);
			if (current) {
				current = {
					...current,
					status: "FAILED",
					attempts: data.attempts,
					lockedAt: null,
					error: data.error,
				};
			}
		},
	} as unknown as ReminderRepository;

	return { repository, getCurrent: () => current, scheduledRetries, markedFailures };
};

const makeProcessingReminder = (attempts = 0): ReminderEntity => ({
	id: "rem-1",
	userId: "u1",
	chatId: "chat-1",
	text: "Позвонить маме",
	remindAt: new Date("2027-01-01T12:00:00.000Z"),
	nextAttemptAt: new Date("2027-01-01T12:00:00.000Z"),
	hasTime: true,
	recurrence: null,
	status: "PROCESSING",
	attempts,
	lockedAt: new Date("2027-01-01T12:00:05.000Z"),
	error: null,
	sentAt: null,
	createdAt: new Date("2027-01-01T10:00:00.000Z"),
	updatedAt: new Date("2027-01-01T12:00:05.000Z"),
});

describe("RecordReminderDeliveryFailureUseCase", () => {
	it("re-queues reminder across all 5 transient failures and marks FAILED only on the 6th failure", async () => {
		const store = createMemoryStore(makeProcessingReminder(0));
		const useCase = new RecordReminderDeliveryFailureUseCase(store.repository);

		let currentTime = new Date("2027-01-01T12:00:10.000Z");

		for (let i = 0; i < REMINDER_RETRY_BACKOFF_MS.length; i++) {
			const res = await useCase.execute({
				reminderId: "rem-1",
				reason: `503 Service Unavailable (#${i + 1})`,
				retryable: true,
				now: currentTime,
			});

			assert.equal(res.status, "PENDING");
			assert.equal(res.attempts, i + 1);
			assert.ok(res.nextAttemptAt);
			assert.equal(
				res.nextAttemptAt.getTime() - currentTime.getTime(),
				REMINDER_RETRY_BACKOFF_MS[i],
			);
			assert.equal(store.getCurrent()?.lockedAt, null);
			currentTime = res.nextAttemptAt;
		}

		assert.equal(store.scheduledRetries.length, 5);
		assert.equal(store.markedFailures.length, 0);

		// 6th failure -> permanently FAILED
		const finalRes = await useCase.execute({
			reminderId: "rem-1",
			reason: "503 Service Unavailable (#6)",
			retryable: true,
			now: currentTime,
		});

		assert.deepEqual(finalRes, { status: "FAILED", attempts: 6, nextAttemptAt: null });
		assert.equal(store.getCurrent()?.status, "FAILED");
		assert.equal(store.getCurrent()?.lockedAt, null);
		assert.equal(store.markedFailures.length, 1);
	});

	it("marks reminder permanently FAILED on first attempt when error is not retryable (403/400)", async () => {
		const store = createMemoryStore(makeProcessingReminder(0));
		const useCase = new RecordReminderDeliveryFailureUseCase(store.repository);

		const res = await useCase.execute({
			reminderId: "rem-1",
			reason: "403: Forbidden: bot was blocked by the user",
			retryable: false,
			now: new Date("2027-01-01T12:00:10.000Z"),
		});

		assert.deepEqual(res, { status: "FAILED", attempts: 1, nextAttemptAt: null });
		assert.equal(store.scheduledRetries.length, 0);
		assert.equal(store.markedFailures.length, 1);
	});

	it("schedules retry using retryAfterMs when Telegram returns 429 Too Many Requests", async () => {
		const store = createMemoryStore(makeProcessingReminder(0));
		const useCase = new RecordReminderDeliveryFailureUseCase(store.repository);
		const now = new Date("2027-01-01T12:00:10.000Z");

		const res = await useCase.execute({
			reminderId: "rem-1",
			reason: "429: Too Many Requests",
			retryable: true,
			retryAfterMs: 75_000,
			now,
		});

		assert.equal(res.status, "PENDING");
		assert.equal(res.attempts, 1);
		assert.equal(res.nextAttemptAt?.getTime(), now.getTime() + 75_000);
	});

	it("truncates oversized error strings to REMINDER_ERROR_MAX_LENGTH", async () => {
		const store = createMemoryStore(makeProcessingReminder(0));
		const useCase = new RecordReminderDeliveryFailureUseCase(store.repository);

		await useCase.execute({
			reminderId: "rem-1",
			reason: "E".repeat(REMINDER_ERROR_MAX_LENGTH + 300),
			retryable: false,
		});

		assert.equal(store.markedFailures[0].error.length, REMINDER_ERROR_MAX_LENGTH);
	});

	it("returns NOT_FOUND safely when reminder does not exist", async () => {
		const store = createMemoryStore(null);
		const useCase = new RecordReminderDeliveryFailureUseCase(store.repository);

		const res = await useCase.execute({
			reminderId: "missing-id",
			reason: "network error",
			retryable: true,
		});

		assert.deepEqual(res, { status: "NOT_FOUND", attempts: 0, nextAttemptAt: null });
	});
});
