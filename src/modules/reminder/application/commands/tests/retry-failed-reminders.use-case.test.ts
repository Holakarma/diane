import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ReminderEntity, ReminderRepository } from "../../../domain";
import { RetryFailedRemindersUseCase } from "../retry-failed-reminders.use-case";

const makeReminder = (overrides: Partial<ReminderEntity>): ReminderEntity => ({
	id: "rem-1",
	userId: "u1",
	chatId: "chat-1",
	text: "Test",
	remindAt: new Date("2027-01-01T10:00:00.000Z"),
	nextAttemptAt: new Date("2027-01-01T10:00:00.000Z"),
	hasTime: true,
	recurrence: null,
	status: "FAILED",
	attempts: 6,
	lockedAt: null,
	error: "503 Service Unavailable",
	sentAt: null,
	createdAt: new Date("2027-01-01T09:00:00.000Z"),
	updatedAt: new Date("2027-01-01T11:00:00.000Z"),
	...overrides,
});

describe("RetryFailedRemindersUseCase", () => {
	it("re-queues only target user's FAILED reminders with reset attempts and error", async () => {
		const retryNow = new Date("2027-01-02T09:00:00.000Z");
		const items: ReminderEntity[] = [
			makeReminder({ id: "u1-failed-1", userId: "u1", status: "FAILED", attempts: 6 }),
			makeReminder({ id: "u1-failed-2", userId: "u1", status: "FAILED", attempts: 1 }),
			makeReminder({ id: "u1-sent", userId: "u1", status: "SENT", attempts: 0, error: null }),
			makeReminder({ id: "u2-failed", userId: "u2", status: "FAILED", attempts: 6 }),
		];

		const repository = {
			retryFailedForUser: async (userId: string, now: Date): Promise<number> => {
				let count = 0;
				for (const item of items) {
					if (item.userId === userId && item.status === "FAILED") {
						item.status = "PENDING";
						item.attempts = 0;
						item.nextAttemptAt = now;
						item.lockedAt = null;
						item.error = null;
						count++;
					}
				}
				return count;
			},
		} as unknown as ReminderRepository;

		const useCase = new RetryFailedRemindersUseCase(repository);
		const requeued = await useCase.execute("u1", retryNow);

		assert.equal(requeued, 2);
		for (const id of ["u1-failed-1", "u1-failed-2"]) {
			const item = items.find((i) => i.id === id);
			assert.equal(item?.status, "PENDING");
			assert.equal(item?.attempts, 0);
			assert.equal(item?.error, null);
			assert.equal(item?.nextAttemptAt.toISOString(), retryNow.toISOString());
		}
		assert.equal(items.find((i) => i.id === "u1-sent")?.status, "SENT");
		assert.equal(items.find((i) => i.id === "u2-failed")?.status, "FAILED");

		// Second call returns 0
		assert.equal(await useCase.execute("u1", retryNow), 0);
	});
});
