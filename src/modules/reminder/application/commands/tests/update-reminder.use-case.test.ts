import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ReminderEntity, ReminderRepository, UpdateReminderRecord } from "../../../domain";
import { UpdateReminderUseCase } from "../update-reminder.use-case";

const makeReminder = (overrides: Partial<ReminderEntity> = {}): ReminderEntity => ({
	id: "rem-1",
	userId: "u1",
	chatId: "chat-1",
	text: "Купить молоко",
	// 2027-01-02 19:00 MSK = 16:00Z
	remindAt: new Date("2027-01-02T16:00:00.000Z"),
	nextAttemptAt: new Date("2027-01-02T16:00:00.000Z"),
	hasTime: true,
	recurrence: null,
	status: "PENDING",
	attempts: 0,
	lockedAt: null,
	error: null,
	sentAt: null,
	createdAt: new Date("2027-01-02T09:00:00.000Z"),
	updatedAt: new Date("2027-01-02T09:00:00.000Z"),
	...overrides,
});

const createRepoStub = (initial: ReminderEntity[]) => {
	const items = initial.map((item) => ({ ...item }));
	const updates: UpdateReminderRecord[] = [];
	const repository = {
		findById: async (id: string): Promise<ReminderEntity | null> =>
			items.find((item) => item.id === id) ?? null,
		updatePending: async (data: UpdateReminderRecord): Promise<ReminderEntity | null> => {
			const target = items.find(
				(item) =>
					item.id === data.reminderId &&
					item.userId === data.userId &&
					item.status === "PENDING",
			);
			if (!target) return null;
			updates.push(data);
			target.text = data.text;
			target.remindAt = data.remindAt;
			target.nextAttemptAt = data.remindAt;
			target.hasTime = data.hasTime;
			target.recurrence = data.recurrence;
			target.attempts = 0;
			target.lockedAt = null;
			target.error = null;
			return { ...target };
		},
	} as unknown as ReminderRepository;

	return { repository, items, updates };
};

describe("UpdateReminderUseCase", () => {
	// 2027-01-02 12:00 MSK (Saturday) = 09:00Z
	const now = new Date("2027-01-02T09:00:00.000Z");

	it("updates time only on a one-time reminder while preserving existing date and text", async () => {
		const { repository } = createRepoStub([makeReminder()]);
		const useCase = new UpdateReminderUseCase(repository);

		const updated = await useCase.execute({
			userId: "u1",
			reminderId: "rem-1",
			time: "21:30",
			timezone: "Europe/Moscow",
			now,
		});

		assert.ok(updated);
		assert.equal(updated.text, "Купить молоко");
		assert.equal(updated.remindAt.toISOString(), "2027-01-02T18:30:00.000Z");
		assert.equal(updated.hasTime, true);
		assert.equal(updated.recurrence, null);
	});

	it("updates text only without modifying existing schedule", async () => {
		const existing = makeReminder({ remindAt: new Date("2027-01-02T16:00:00.000Z") });
		const { repository } = createRepoStub([existing]);
		const useCase = new UpdateReminderUseCase(repository);

		const updated = await useCase.execute({
			userId: "u1",
			reminderId: "rem-1",
			text: "Купить молоко и хлеб",
			timezone: "Europe/Moscow",
			now,
		});

		assert.ok(updated);
		assert.equal(updated.text, "Купить молоко и хлеб");
		assert.equal(updated.remindAt.toISOString(), "2027-01-02T16:00:00.000Z");
	});

	it("converts a one-time reminder into a recurring reminder and preserves its local time if omitted", async () => {
		const { repository } = createRepoStub([makeReminder()]);
		const useCase = new UpdateReminderUseCase(repository);

		// Existing time is 19:00 MSK; convert to WEEKLY Tuesdays (ISO 2) -> 2027-01-05 19:00 MSK = 16:00Z
		const updated = await useCase.execute({
			userId: "u1",
			reminderId: "rem-1",
			mode: "RECURRING",
			recurrence: { frequency: "WEEKLY", daysOfWeek: [2] },
			timezone: "Europe/Moscow",
			now,
		});

		assert.ok(updated);
		assert.equal(updated.remindAt.toISOString(), "2027-01-05T16:00:00.000Z");
		assert.deepEqual(updated.recurrence, {
			frequency: "WEEKLY",
			interval: 1,
			daysOfWeek: [2],
			dayOfMonth: null,
			month: null,
			time: "19:00",
		});
	});

	it("converts a recurring reminder into a one-time reminder and clears recurrence", async () => {
		const recurring = makeReminder({
			text: "Выпить витамины",
			remindAt: new Date("2027-01-03T06:00:00.000Z"),
			recurrence: {
				frequency: "DAILY",
				interval: 1,
				daysOfWeek: [],
				dayOfMonth: null,
				month: null,
				time: "09:00",
			},
		});
		const { repository } = createRepoStub([recurring]);
		const useCase = new UpdateReminderUseCase(repository);

		const updated = await useCase.execute({
			userId: "u1",
			reminderId: "rem-1",
			mode: "ONE_TIME",
			date: "2027-01-04",
			timezone: "Europe/Moscow",
			now,
		});

		assert.ok(updated);
		assert.equal(updated.recurrence, null);
		// Preserves 09:00 MSK from prior recurrence -> 2027-01-04T06:00:00.000Z
		assert.equal(updated.remindAt.toISOString(), "2027-01-04T06:00:00.000Z");
	});

	it("updates time on a recurring reminder while keeping its weekday cadence", async () => {
		const recurring = makeReminder({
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
		});
		const { repository } = createRepoStub([recurring]);
		const useCase = new UpdateReminderUseCase(repository);

		const updated = await useCase.execute({
			userId: "u1",
			reminderId: "rem-1",
			time: "20:00",
			timezone: "Europe/Moscow",
			now,
		});

		assert.ok(updated);
		assert.equal(updated.remindAt.toISOString(), "2027-01-07T17:00:00.000Z");
		assert.deepEqual(updated.recurrence, {
			frequency: "WEEKLY",
			interval: 1,
			daysOfWeek: [4],
			dayOfMonth: null,
			month: null,
			time: "20:00",
		});
	});

	it("returns null for non-owned or non-PENDING reminders and rejects past times", async () => {
		const { repository } = createRepoStub([
			makeReminder({ id: "rem-other", userId: "u2" }),
			makeReminder({ id: "rem-sent", status: "SENT" }),
			makeReminder({ id: "rem-1" }),
		]);
		const useCase = new UpdateReminderUseCase(repository);

		assert.equal(
			await useCase.execute({ userId: "u1", reminderId: "rem-other", time: "20:00", now }),
			null,
		);
		assert.equal(
			await useCase.execute({ userId: "u1", reminderId: "rem-sent", time: "20:00", now }),
			null,
		);

		await assert.rejects(
			() =>
				useCase.execute({
					userId: "u1",
					reminderId: "rem-1",
					date: "2027-01-02",
					time: "08:00",
					timezone: "Europe/Moscow",
					now,
				}),
			/уже в прошлом/,
		);
	});
});
