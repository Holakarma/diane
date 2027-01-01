import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	DueReminderEntity,
	ReminderRepository,
	RescheduleRecurringReminderRecord,
} from "../../../domain";
import { MarkReminderSentUseCase } from "../mark-reminder-sent.use-case";

const makeDueReminder = (overrides: Partial<DueReminderEntity> = {}): DueReminderEntity => ({
	id: "rem-1",
	userId: "u1",
	chatId: "chat-1",
	text: "Выпить железо",
	remindAt: new Date("2027-01-07T06:00:00.000Z"), // Thu 09:00 MSK
	nextAttemptAt: new Date("2027-01-07T06:00:00.000Z"),
	hasTime: true,
	recurrence: null,
	status: "PROCESSING",
	attempts: 0,
	lockedAt: new Date("2027-01-07T06:00:02.000Z"),
	error: null,
	sentAt: null,
	createdAt: new Date("2027-01-01T10:00:00.000Z"),
	updatedAt: new Date("2027-01-07T06:00:02.000Z"),
	userTimezone: "Europe/Moscow",
	...overrides,
});

const createRepoStub = (reminder: DueReminderEntity | null) => {
	const markSentCalls: Array<{ id: string; sentAt: Date }> = [];
	const rescheduleCalls: RescheduleRecurringReminderRecord[] = [];

	const repository = {
		findByIdWithTimezone: async (id: string) =>
			reminder && reminder.id === id ? { ...reminder } : null,
		markSent: async (id: string, sentAt: Date) => {
			markSentCalls.push({ id, sentAt });
		},
		rescheduleNextOccurrence: async (data: RescheduleRecurringReminderRecord) => {
			rescheduleCalls.push(data);
			return true;
		},
	} as unknown as ReminderRepository;

	return { repository, markSentCalls, rescheduleCalls };
};

describe("MarkReminderSentUseCase", () => {
	it("marks one-time reminder as SENT", async () => {
		const { repository, markSentCalls, rescheduleCalls } = createRepoStub(
			makeDueReminder({ recurrence: null }),
		);
		const useCase = new MarkReminderSentUseCase(repository);
		const sentAt = new Date("2027-01-07T06:00:05.000Z");

		await useCase.execute("rem-1", sentAt);

		assert.equal(markSentCalls.length, 1);
		assert.deepEqual(markSentCalls[0], { id: "rem-1", sentAt });
		assert.equal(rescheduleCalls.length, 0);
	});

	it("reschedules recurring reminder to next occurrence in user timezone instead of closing it", async () => {
		const { repository, markSentCalls, rescheduleCalls } = createRepoStub(
			makeDueReminder({
				recurrence: {
					frequency: "WEEKLY",
					interval: 1,
					daysOfWeek: [4],
					dayOfMonth: null,
					month: null,
					time: "09:00",
				},
			}),
		);
		const useCase = new MarkReminderSentUseCase(repository);
		const sentAt = new Date("2027-01-07T06:00:05.000Z");

		await useCase.execute("rem-1", sentAt);

		assert.equal(markSentCalls.length, 0);
		assert.equal(rescheduleCalls.length, 1);
		assert.equal(rescheduleCalls[0].reminderId, "rem-1");
		assert.equal(rescheduleCalls[0].sentAt, sentAt);
		// Next Thursday 2027-01-14 09:00 MSK = 06:00Z
		assert.equal(rescheduleCalls[0].nextRemindAt.toISOString(), "2027-01-14T06:00:00.000Z");
	});

	it("does NOT double-advance a recurring reminder if duplicate DELIVERED arrives when status is already PENDING", async () => {
		const { repository, rescheduleCalls } = createRepoStub(
			makeDueReminder({
				status: "PENDING",
				recurrence: {
					frequency: "DAILY",
					interval: 1,
					daysOfWeek: [],
					dayOfMonth: null,
					month: null,
					time: "20:00",
				},
			}),
		);
		const useCase = new MarkReminderSentUseCase(repository);

		await useCase.execute("rem-1", new Date("2027-01-07T17:00:05.000Z"));

		assert.equal(rescheduleCalls.length, 0);
	});

	it("returns safely when reminder does not exist", async () => {
		const { repository, markSentCalls, rescheduleCalls } = createRepoStub(null);
		const useCase = new MarkReminderSentUseCase(repository);

		await useCase.execute("missing-id", new Date("2027-01-07T06:00:05.000Z"));

		assert.equal(markSentCalls.length, 0);
		assert.equal(rescheduleCalls.length, 0);
	});
});
