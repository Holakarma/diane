import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EventEmitter2 } from "@nestjs/event-emitter";
import {
	DueReminderEntity,
	REMINDER_EVENTS,
	ReminderDueEvent,
	ReminderRepository,
} from "../../../domain";
import { DispatchDueRemindersUseCase } from "../dispatch-due-reminders.use-case";

const makeDueReminder = (overrides: Partial<DueReminderEntity>): DueReminderEntity => ({
	id: "rem-1",
	userId: "u1",
	chatId: "chat-1",
	text: "Напоминание",
	remindAt: new Date("2027-01-01T10:00:00.000Z"),
	nextAttemptAt: new Date("2027-01-01T10:00:00.000Z"),
	hasTime: true,
	recurrence: null,
	status: "PROCESSING",
	attempts: 0,
	lockedAt: new Date("2027-01-01T12:00:00.000Z"),
	error: null,
	sentAt: null,
	createdAt: new Date("2027-01-01T09:00:00.000Z"),
	updatedAt: new Date("2027-01-01T12:00:00.000Z"),
	userTimezone: "Europe/Moscow",
	...overrides,
});

describe("DispatchDueRemindersUseCase", () => {
	it("does NOT claim reminders when no listener is registered (prevents startup-race loss)", async () => {
		const emitter = new EventEmitter2();
		let claimCalled = false;
		const repository = {
			claimDueReminders: async () => {
				claimCalled = true;
				return [];
			},
		} as unknown as ReminderRepository;

		const useCase = new DispatchDueRemindersUseCase(repository, emitter);
		const count = await useCase.execute({ now: new Date("2027-01-01T12:00:00.000Z") });

		assert.equal(count, 0);
		assert.equal(claimCalled, false);
	});

	it("delivers overdue reminders after arbitrarily long server downtime with full metadata", async () => {
		const emitter = new EventEmitter2();
		const received: ReminderDueEvent[] = [];
		emitter.on(REMINDER_EVENTS.DUE, (event: ReminderDueEvent) => {
			received.push(event);
		});

		const monthOldReminder = makeDueReminder({
			id: "rem-old",
			remindAt: new Date("2026-12-01T08:00:00.000Z"),
			nextAttemptAt: new Date("2026-12-01T08:00:00.000Z"),
			hasTime: false,
			attempts: 2,
			userTimezone: "Asia/Yekaterinburg",
		});

		const repository = {
			claimDueReminders: async () => [monthOldReminder],
		} as unknown as ReminderRepository;

		const useCase = new DispatchDueRemindersUseCase(repository, emitter);
		const count = await useCase.execute({
			now: new Date("2027-01-15T12:00:00.000Z"),
			sameChatPacingMs: 0,
		});

		assert.equal(count, 1);
		assert.equal(received.length, 1);
		assert.equal(received[0].reminderId, "rem-old");
		assert.equal(received[0].remindAt.toISOString(), "2026-12-01T08:00:00.000Z");
		assert.equal(received[0].hasTime, false);
		assert.equal(received[0].timezone, "Asia/Yekaterinburg");
		assert.equal(received[0].attempt, 3);
	});

	it("isolates unexpected listener crash on one item so remaining reminders in batch are NOT lost", async () => {
		const emitter = new EventEmitter2();
		const processedIds: string[] = [];

		emitter.on(REMINDER_EVENTS.DUE, async (event: ReminderDueEvent) => {
			if (event.reminderId === "rem-2") {
				throw new Error("Simulated unhandled listener crash");
			}
			processedIds.push(event.reminderId);
		});

		const batch = [
			makeDueReminder({ id: "rem-1", chatId: "c1" }),
			makeDueReminder({ id: "rem-2", chatId: "c2" }),
			makeDueReminder({ id: "rem-3", chatId: "c3" }),
			makeDueReminder({ id: "rem-4", chatId: "c4" }),
		];

		const repository = {
			claimDueReminders: async () => batch,
		} as unknown as ReminderRepository;

		const useCase = new DispatchDueRemindersUseCase(repository, emitter);
		const count = await useCase.execute({ sameChatPacingMs: 0 });

		assert.equal(count, 4);
		assert.deepEqual(processedIds, ["rem-1", "rem-3", "rem-4"]);
	});

	it("paces bursts to the same chatId to avoid Telegram 429, while sending distinct chats without delay", async () => {
		const emitter = new EventEmitter2();
		emitter.on(REMINDER_EVENTS.DUE, async () => {
			// Delivered immediately
		});

		const batch = [
			makeDueReminder({ id: "rem-1", chatId: "chat-A" }),
			makeDueReminder({ id: "rem-2", chatId: "chat-B" }),
			makeDueReminder({ id: "rem-3", chatId: "chat-A" }),
			makeDueReminder({ id: "rem-4", chatId: "chat-A" }),
		];

		const repository = {
			claimDueReminders: async () => batch,
		} as unknown as ReminderRepository;

		const sleepCalls: number[] = [];
		const useCase = new DispatchDueRemindersUseCase(repository, emitter);
		const count = await useCase.execute({
			sameChatPacingMs: 1_100,
			sleepFn: async (ms) => {
				sleepCalls.push(ms);
			},
		});

		assert.equal(count, 4);
		// Only rem-3 and rem-4 hit an already-messaged chat-A
		assert.equal(sleepCalls.length, 2);
		for (const ms of sleepCalls) {
			assert.ok(ms > 0 && ms <= 1_100);
		}
	});

	it("forwards custom batchSize to claimDueReminders", async () => {
		const emitter = new EventEmitter2();
		emitter.on(REMINDER_EVENTS.DUE, () => {});

		let receivedBatchSize = 0;
		const repository = {
			claimDueReminders: async (_now: Date, batchSize: number) => {
				receivedBatchSize = batchSize;
				return [];
			},
		} as unknown as ReminderRepository;

		const useCase = new DispatchDueRemindersUseCase(repository, emitter);
		await useCase.execute({ batchSize: 15 });
		assert.equal(receivedBatchSize, 15);
	});
});
