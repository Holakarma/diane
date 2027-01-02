import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { Context, Telegraf } from "telegraf";
import {
	DispatchDueRemindersUseCase,
	MarkReminderSentUseCase,
	RecordReminderDeliveryFailureUseCase,
	RecoverStuckRemindersUseCase,
	RetryFailedRemindersUseCase,
} from "@/modules/reminder/application";
import {
	CreateReminderRecord,
	DueReminderEntity,
	MarkReminderFailedRecord,
	REMINDER_EVENTS,
	ReminderDeliveredEvent,
	ReminderDeliveryFailedEvent,
	ReminderDueEvent,
	ReminderEntity,
	ReminderRepository,
	RescheduleRecurringReminderRecord,
	ScheduleReminderRetryRecord,
} from "@/modules/reminder/domain";
import { ReminderDeliveryResultListener } from "@/modules/reminder/infrastructure";
import { TELEGRAM_SEND_TIMEOUT_MS } from "../../constants";
import { ReminderDueListener } from "../reminder-due.listener";

const makeEvent = (overrides: Partial<ReminderDueEvent> = {}): ReminderDueEvent =>
	new ReminderDueEvent(
		overrides.reminderId ?? "rem-1",
		overrides.chatId ?? "chat-1",
		overrides.text ?? "Купить молоко",
		overrides.remindAt ?? new Date(),
		overrides.hasTime ?? true,
		overrides.timezone ?? "Europe/Moscow",
		overrides.attempt ?? 1,
	);

class EndToEndReminderRepo extends ReminderRepository {
	public readonly items: ReminderEntity[] = [];

	async findById(id: string): Promise<ReminderEntity | null> {
		return this.items.find((item) => item.id === id) ?? null;
	}

	async findByIdWithTimezone(id: string): Promise<DueReminderEntity | null> {
		const target = this.items.find((item) => item.id === id);
		return target ? { ...target, userTimezone: "Europe/Moscow" } : null;
	}

	async create(data: CreateReminderRecord): Promise<ReminderEntity> {
		const now = new Date();
		const entity: ReminderEntity = {
			id: `rem-${this.items.length + 1}`,
			userId: data.userId,
			chatId: data.chatId,
			text: data.text,
			remindAt: data.remindAt,
			nextAttemptAt: data.remindAt,
			hasTime: data.hasTime,
			recurrence: data.recurrence ?? null,
			status: "PENDING",
			attempts: 0,
			lockedAt: null,
			error: null,
			sentAt: null,
			createdAt: now,
			updatedAt: now,
		};
		this.items.push(entity);
		return entity;
	}

	async updatePending(): Promise<ReminderEntity | null> {
		return null;
	}

	async linkMessage(): Promise<void> {}

	async findByMessage(): Promise<ReminderEntity[]> {
		return [];
	}

	async listPending(userId: string): Promise<ReminderEntity[]> {
		return this.items.filter((item) => item.userId === userId && item.status === "PENDING");
	}

	async listFailed(userId: string, limit: number): Promise<ReminderEntity[]> {
		return this.items
			.filter((item) => item.userId === userId && item.status === "FAILED")
			.slice(0, limit);
	}

	async cancelPending(userId: string, id: string): Promise<boolean> {
		const target = this.items.find(
			(item) => item.id === id && item.userId === userId && item.status === "PENDING",
		);
		if (!target) return false;
		target.status = "CANCELLED";
		return true;
	}

	async retryFailedForUser(userId: string, now: Date): Promise<number> {
		let count = 0;
		for (const item of this.items) {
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
	}

	async claimDueReminders(now: Date, batchSize: number): Promise<DueReminderEntity[]> {
		const due = this.items
			.filter((item) => item.status === "PENDING" && item.nextAttemptAt <= now)
			.slice(0, batchSize);
		for (const item of due) {
			item.status = "PROCESSING";
			item.lockedAt = now;
		}
		return due.map((item) => ({ ...item, userTimezone: "Europe/Moscow" }));
	}

	async markSent(reminderId: string, sentAt: Date): Promise<void> {
		const target = this.items.find((item) => item.id === reminderId);
		if (target) {
			target.status = "SENT";
			target.sentAt = sentAt;
			target.lockedAt = null;
			target.error = null;
		}
	}

	async rescheduleNextOccurrence(data: RescheduleRecurringReminderRecord): Promise<boolean> {
		const target = this.items.find(
			(item) =>
				item.id === data.reminderId &&
				item.status === "PROCESSING" &&
				item.recurrence !== null,
		);
		if (!target) {
			return false;
		}
		target.status = "PENDING";
		target.remindAt = data.nextRemindAt;
		target.nextAttemptAt = data.nextRemindAt;
		target.sentAt = data.sentAt;
		target.attempts = 0;
		target.lockedAt = null;
		target.error = null;
		return true;
	}

	async scheduleRetry(data: ScheduleReminderRetryRecord): Promise<void> {
		const target = this.items.find((item) => item.id === data.reminderId);
		if (target) {
			target.status = "PENDING";
			target.attempts = data.attempts;
			target.nextAttemptAt = data.nextAttemptAt;
			target.lockedAt = null;
			target.error = data.error;
		}
	}

	async markFailed(data: MarkReminderFailedRecord): Promise<void> {
		const target = this.items.find((item) => item.id === data.reminderId);
		if (target) {
			target.status = "FAILED";
			target.attempts = data.attempts;
			target.lockedAt = null;
			target.error = data.error;
		}
	}

	async recoverStuckProcessing(leaseExpiredBefore: Date): Promise<number> {
		let count = 0;
		for (const item of this.items) {
			if (
				item.status === "PROCESSING" &&
				((item.lockedAt !== null && item.lockedAt < leaseExpiredBefore) ||
					(item.lockedAt === null && item.updatedAt < leaseExpiredBefore))
			) {
				item.status = "PENDING";
				item.lockedAt = null;
				count++;
			}
		}
		return count;
	}
}

describe("ReminderDueListener", () => {
	it("sends message and emits DELIVERED on success without emitting DELIVERY_FAILED", async () => {
		const emitter = new EventEmitter2();
		const delivered: ReminderDeliveredEvent[] = [];
		const failed: ReminderDeliveryFailedEvent[] = [];
		emitter.on(REMINDER_EVENTS.DELIVERED, (e: ReminderDeliveredEvent) => delivered.push(e));
		emitter.on(REMINDER_EVENTS.DELIVERY_FAILED, (e: ReminderDeliveryFailedEvent) =>
			failed.push(e),
		);

		const sentMessages: Array<{ chatId: string; text: string }> = [];
		const fakeBot = {
			telegram: {
				sendMessage: async (chatId: string, text: string) => {
					sentMessages.push({ chatId, text });
				},
			},
		} as unknown as Telegraf<Context>;

		const listener = new ReminderDueListener(fakeBot, emitter);
		await listener.handle(makeEvent({ reminderId: "rem-42", chatId: "999", text: "Привет" }));

		assert.equal(sentMessages.length, 1);
		assert.equal(sentMessages[0].chatId, "999");
		assert.match(sentMessages[0].text, /Привет/);
		assert.equal(delivered.length, 1);
		assert.equal(delivered[0].reminderId, "rem-42");
		assert.equal(failed.length, 0);
	});

	it("NEVER emits DELIVERY_FAILED if sendMessage succeeded and DELIVERED listener threw DB error", async () => {
		const emitter = new EventEmitter2();
		const failed: ReminderDeliveryFailedEvent[] = [];
		emitter.on(REMINDER_EVENTS.DELIVERED, async () => {
			throw new Error("Postgres connection reset");
		});
		emitter.on(REMINDER_EVENTS.DELIVERY_FAILED, (e: ReminderDeliveryFailedEvent) =>
			failed.push(e),
		);

		const fakeBot = {
			telegram: { sendMessage: async () => ({ message_id: 1 }) },
		} as unknown as Telegraf<Context>;

		const listener = new ReminderDueListener(fakeBot, emitter);
		await assert.doesNotReject(() => listener.handle(makeEvent()));
		assert.equal(failed.length, 0);
	});

	it("does not throw if DELIVERY_FAILED listener also fails (DB completely down)", async () => {
		const emitter = new EventEmitter2();
		emitter.on(REMINDER_EVENTS.DELIVERY_FAILED, async () => {
			throw new Error("Postgres completely down");
		});

		const fakeBot = {
			telegram: {
				sendMessage: async () => {
					throw new Error("connect ETIMEDOUT");
				},
			},
		} as unknown as Telegraf<Context>;

		const listener = new ReminderDueListener(fakeBot, emitter);
		await assert.doesNotReject(() => listener.handle(makeEvent()));
	});

	it("emits retryable DELIVERY_FAILED with retryAfterMs on 429 and permanent on 403", async () => {
		const emitter = new EventEmitter2();
		const failed: ReminderDeliveryFailedEvent[] = [];
		emitter.on(REMINDER_EVENTS.DELIVERY_FAILED, (e: ReminderDeliveryFailedEvent) =>
			failed.push(e),
		);

		const bot429 = {
			telegram: {
				sendMessage: async () => {
					throw {
						response: {
							error_code: 429,
							description: "Too Many Requests: retry after 12",
							parameters: { retry_after: 12 },
						},
					};
				},
			},
		} as unknown as Telegraf<Context>;

		const bot403 = {
			telegram: {
				sendMessage: async () => {
					throw {
						response: {
							error_code: 403,
							description: "Forbidden: bot was blocked by the user",
						},
					};
				},
			},
		} as unknown as Telegraf<Context>;

		await new ReminderDueListener(bot429, emitter).handle(makeEvent({ reminderId: "r-429" }));
		await new ReminderDueListener(bot403, emitter).handle(makeEvent({ reminderId: "r-403" }));

		assert.equal(failed.length, 2);
		assert.equal(failed[0].reminderId, "r-429");
		assert.equal(failed[0].retryable, true);
		assert.equal(failed[0].retryAfterMs, 12_000);

		assert.equal(failed[1].reminderId, "r-403");
		assert.equal(failed[1].retryable, false);
		assert.equal(failed[1].retryAfterMs, undefined);
	});

	it("times out a hung Telegram sendMessage socket and marks failure as retryable", async (t) => {
		t.mock.timers.enable({ apis: ["setTimeout"] });

		const emitter = new EventEmitter2();
		const failed: ReminderDeliveryFailedEvent[] = [];
		emitter.on(REMINDER_EVENTS.DELIVERY_FAILED, (e: ReminderDeliveryFailedEvent) =>
			failed.push(e),
		);

		const hungBot = {
			telegram: {
				sendMessage: () =>
					new Promise<void>(() => {
						// Simulates hung TCP connection to api.telegram.org
					}),
			},
		} as unknown as Telegraf<Context>;

		const listener = new ReminderDueListener(hungBot, emitter);
		const handlePromise = listener.handle(makeEvent({ reminderId: "rem-hung" }));

		t.mock.timers.tick(TELEGRAM_SEND_TIMEOUT_MS + 1);
		await handlePromise;

		assert.equal(failed.length, 1);
		assert.equal(failed[0].reminderId, "rem-hung");
		assert.equal(failed[0].retryable, true);
		assert.match(failed[0].reason, /timed out/);
	});

	it("end-to-end: survives downtime, 503 + 429 + network errors, mid-flight crash, and manual retry", async () => {
		const repo = new EndToEndReminderRepo();
		const emitter = new EventEmitter2();

		const dispatchUseCase = new DispatchDueRemindersUseCase(repo, emitter);
		const recoverUseCase = new RecoverStuckRemindersUseCase(repo);
		const retryFailedUseCase = new RetryFailedRemindersUseCase(repo);
		const markSentUseCase = new MarkReminderSentUseCase(repo);
		const recordFailureUseCase = new RecordReminderDeliveryFailureUseCase(repo);
		const resultListener = new ReminderDeliveryResultListener(
			markSentUseCase,
			recordFailureUseCase,
		);

		// Scenario 1: 503 -> 429 -> ECONNRESET -> SUCCESS (delivered with delay notice)
		const outcomes: Array<() => Promise<void>> = [
			async () => {
				throw { response: { error_code: 503, description: "Service Unavailable" } };
			},
			async () => {
				throw {
					response: {
						error_code: 429,
						description: "Too Many Requests: retry after 10",
						parameters: { retry_after: 10 },
					},
				};
			},
			async () => {
				throw new Error("read ECONNRESET");
			},
			async () => {
				// Succeeds on 4th attempt
			},
		];

		let callIndex = 0;
		const sentPayloads: string[] = [];
		const flakyBot = {
			telegram: {
				sendMessage: async (_chatId: string, text: string) => {
					const action = outcomes[callIndex++];
					if (action) {
						await action();
					}
					sentPayloads.push(text);
				},
			},
		} as unknown as Telegraf<Context>;

		const dueListener = new ReminderDueListener(flakyBot, emitter);
		emitter.on(REMINDER_EVENTS.DUE, (e: ReminderDueEvent) => dueListener.handle(e));
		emitter.on(REMINDER_EVENTS.DELIVERED, (e: ReminderDeliveredEvent) =>
			resultListener.handleDelivered(e),
		);
		emitter.on(REMINDER_EVENTS.DELIVERY_FAILED, (e: ReminderDeliveryFailedEvent) =>
			resultListener.handleDeliveryFailed(e),
		);

		const created = await repo.create({
			userId: "u1",
			chatId: "chat-1",
			text: "Важная встреча",
			remindAt: new Date("2027-01-01T08:00:00.000Z"),
			hasTime: true,
		});

		// Attempt 1 (after 2 hours downtime) -> 503 -> PENDING retry #1
		await dispatchUseCase.execute({
			now: new Date("2027-01-01T10:00:00.000Z"),
			sameChatPacingMs: 0,
		});
		assert.equal(created.status, "PENDING");
		assert.equal(created.attempts, 1);

		// Attempt 2 -> 429 -> PENDING retry #2
		await dispatchUseCase.execute({
			now: new Date(created.nextAttemptAt.getTime() + 1_000),
			sameChatPacingMs: 0,
		});
		assert.equal(created.status, "PENDING");
		assert.equal(created.attempts, 2);

		// Attempt 3 -> ECONNRESET -> PENDING retry #3
		await dispatchUseCase.execute({
			now: new Date(created.nextAttemptAt.getTime() + 1_000),
			sameChatPacingMs: 0,
		});
		assert.equal(created.status, "PENDING");
		assert.equal(created.attempts, 3);

		// Simulate server crash while reminder is claimed in PROCESSING
		created.status = "PROCESSING";
		created.lockedAt = new Date("2027-01-01T10:10:00.000Z");

		// Lease recovery brings it back to PENDING after 3 minutes
		const recovered = await recoverUseCase.execute(new Date("2027-01-01T10:13:00.000Z"));
		assert.equal(recovered, 1);
		assert.equal(created.status, "PENDING");

		// Attempt 4 -> SUCCESS -> SENT!
		await dispatchUseCase.execute({
			now: new Date(created.nextAttemptAt.getTime() + 1_000),
			sameChatPacingMs: 0,
		});
		assert.equal(created.status, "SENT");
		assert.equal(sentPayloads.length, 1);
		assert.match(sentPayloads[0], /Важная встреча/);

		// Scenario 2: Permanent failure -> user unblocks bot -> /reminders retry -> SENT
		const blocked = await repo.create({
			userId: "u1",
			chatId: "chat-1",
			text: "После разблокировки",
			remindAt: new Date("2027-01-01T08:00:00.000Z"),
			hasTime: true,
		});
		blocked.status = "FAILED";
		blocked.attempts = 1;
		blocked.error = "403: Forbidden: bot was blocked by the user";

		const requeued = await retryFailedUseCase.execute(
			"u1",
			new Date("2027-01-01T12:00:00.000Z"),
		);
		assert.equal(requeued, 1);

		await dispatchUseCase.execute({
			now: new Date("2027-01-01T12:00:05.000Z"),
			sameChatPacingMs: 0,
		});
		assert.equal(blocked.status, "SENT");
		assert.equal(sentPayloads.length, 2);

		// Scenario 3: Recurring reminder is delivered and automatically rescheduled to next day
		const recurring = await repo.create({
			userId: "u1",
			chatId: "chat-1",
			text: "Дать кошке витамины",
			remindAt: new Date("2027-01-01T17:00:00.000Z"), // 20:00 MSK
			hasTime: true,
			recurrence: {
				frequency: "DAILY",
				interval: 1,
				daysOfWeek: [],
				dayOfMonth: null,
				month: null,
				time: "20:00",
			},
		});

		await dispatchUseCase.execute({
			now: new Date("2027-01-01T17:00:05.000Z"),
			sameChatPacingMs: 0,
		});
		assert.equal(recurring.status, "PENDING");
		assert.equal(recurring.attempts, 0);
		assert.ok(recurring.sentAt instanceof Date);
		assert.ok(recurring.remindAt.getTime() > new Date("2027-01-01T17:00:00.000Z").getTime());
		assert.equal(sentPayloads.length, 3);
		assert.match(sentPayloads[2], /Дать кошке витамины/);
		assert.match(sentPayloads[2], /🔁 Повторяется: каждый день в 20:00/);
	});
});
