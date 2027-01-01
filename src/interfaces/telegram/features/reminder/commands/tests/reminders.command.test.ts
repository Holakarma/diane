import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ReminderEntity, ReminderFacade } from "@/modules/reminder";
import { UserEntity } from "@/modules/user";
import { TextMessageContext } from "../../../../shared";
import { RemindersCommand } from "../reminders.command";

const testUser: UserEntity = {
	id: "u1",
	username: "tester",
	telegramId: "12345",
	timezone: "Europe/Moscow",
	createdAt: new Date("2027-01-01T00:00:00.000Z"),
};

const makeReminder = (overrides: Partial<ReminderEntity>): ReminderEntity => ({
	id: "rem-1",
	userId: "u1",
	chatId: "12345",
	text: "Позвонить врачу",
	remindAt: new Date("2027-01-02T12:00:00.000Z"),
	nextAttemptAt: new Date("2027-01-02T12:00:00.000Z"),
	hasTime: true,
	recurrence: null,
	status: "PENDING",
	attempts: 0,
	lockedAt: null,
	error: null,
	sentAt: null,
	createdAt: new Date("2027-01-01T10:00:00.000Z"),
	updatedAt: new Date("2027-01-01T10:00:00.000Z"),
	...overrides,
});

const createCtx = (text: string) => {
	const replies: string[] = [];
	const ctx = {
		message: { text },
		reply: async (msg: string) => {
			replies.push(msg);
		},
	} as unknown as TextMessageContext;
	return { ctx, replies };
};

describe("RemindersCommand", () => {
	it("shows empty message when user has neither pending nor failed reminders", async () => {
		const facade = {
			listPending: async () => [],
			listFailed: async () => [],
		} as unknown as ReminderFacade;

		const command = new RemindersCommand(facade);
		const { ctx, replies } = createCtx("/reminders");
		await command.handle(ctx, testUser);

		assert.equal(replies.length, 1);
		assert.match(replies[0], /Активных напоминаний нет/);
	});

	it("shows both pending (with retry badge and recurrence) and failed reminders with /reminders retry hint", async () => {
		const facade = {
			listPending: async () => [
				makeReminder({ text: "Встреча", attempts: 2 }),
				makeReminder({
					id: "rem-rec",
					text: "Выпить железо",
					remindAt: new Date("2027-01-07T06:00:00.000Z"),
					recurrence: {
						frequency: "WEEKLY",
						interval: 1,
						daysOfWeek: [4],
						dayOfMonth: null,
						month: null,
						time: "09:00",
					},
				}),
			],
			listFailed: async () => [
				makeReminder({
					id: "rem-fail",
					text: "Забрать посылку",
					status: "FAILED",
					error: "403: bot blocked",
				}),
			],
		} as unknown as ReminderFacade;

		const command = new RemindersCommand(facade);
		const { ctx, replies } = createCtx("/reminders");
		await command.handle(ctx, testUser);

		assert.equal(replies.length, 1);
		assert.match(replies[0], /Встреча \[повтор #2\]/);
		assert.match(
			replies[0],
			/🔁 каждый четверг в 09:00 \(следующее: 07\.01\.2027 в 09:00\) — Выпить железо/,
		);
		assert.match(replies[0], /Не удалось отправить \(1\)/);
		assert.match(replies[0], /Забрать посылку \(403: bot blocked\)/);
		assert.match(replies[0], /\/reminders retry/);
	});

	it("re-queues failed reminders on /reminders retry and /reminders повторить", async () => {
		let requeueReturn = 2;
		const facade = { retryFailed: async () => requeueReturn } as unknown as ReminderFacade;

		const command = new RemindersCommand(facade);

		const first = createCtx("/reminders retry");
		await command.handle(first.ctx, testUser);
		assert.match(first.replies[0], /Поставлено на повторную отправку: 2/);

		requeueReturn = 0;
		const second = createCtx("/reminders повторить");
		await command.handle(second.ctx, testUser);
		assert.match(second.replies[0], /Неудачных напоминаний для повторной отправки нет/);
	});

	it("replies with usage hint on unknown or extra arguments", async () => {
		const facade = {} as unknown as ReminderFacade;
		const command = new RemindersCommand(facade);

		const unknownArg = createCtx("/reminders foo");
		await command.handle(unknownArg.ctx, testUser);
		assert.match(unknownArg.replies[0], /Формат: \/reminders \[retry\]/);

		const extraArg = createCtx("/reminders retry extra");
		await command.handle(extraArg.ctx, testUser);
		assert.match(extraArg.replies[0], /Формат: \/reminders \[retry\]/);
	});
});
