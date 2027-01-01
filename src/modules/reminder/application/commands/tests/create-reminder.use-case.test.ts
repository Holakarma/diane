import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import { REMINDER_MAX_TEXT_LENGTH } from "../../../constants";
import { CreateReminderRecord, ReminderEntity, ReminderRepository } from "../../../domain";
import { CreateReminderUseCase } from "../create-reminder.use-case";

const createRepoStub = () => {
	const created: CreateReminderRecord[] = [];
	const repository = {
		create: async (data: CreateReminderRecord): Promise<ReminderEntity> => {
			created.push(data);
			const now = new Date();
			return {
				id: `rem-${created.length}`,
				userId: data.userId,
				chatId: data.chatId,
				text: data.text,
				remindAt: data.remindAt,
				nextAttemptAt: data.remindAt,
				hasTime: data.hasTime,
				status: "PENDING",
				attempts: 0,
				lockedAt: null,
				error: null,
				sentAt: null,
				createdAt: now,
				updatedAt: now,
			};
		},
	} as unknown as ReminderRepository;

	return { repository, created };
};

describe("CreateReminderUseCase", () => {
	const baseNow = new Date("2027-01-01T10:00:00.000Z");

	it("rejects empty or whitespace-only text", async () => {
		const { repository, created } = createRepoStub();
		const useCase = new CreateReminderUseCase(repository);

		await assert.rejects(
			() =>
				useCase.execute({
					userId: "u1",
					chatId: "c1",
					text: "   ",
					date: "2027-01-02",
					time: "12:00",
					timezone: "UTC",
					now: baseNow,
				}),
			/не может быть пустым/,
		);
		assert.equal(created.length, 0);
	});

	it("rejects text exceeding REMINDER_MAX_TEXT_LENGTH to prevent Telegram 400 message too long loss", async () => {
		const { repository, created } = createRepoStub();
		const useCase = new CreateReminderUseCase(repository);

		await assert.rejects(
			() =>
				useCase.execute({
					userId: "u1",
					chatId: "c1",
					text: "x".repeat(REMINDER_MAX_TEXT_LENGTH + 1),
					date: "2027-01-02",
					time: "12:00",
					timezone: "UTC",
					now: baseNow,
				}),
			/слишком длинный/,
		);
		assert.equal(created.length, 0);
	});

	it("accepts text of exact REMINDER_MAX_TEXT_LENGTH", async () => {
		const { repository, created } = createRepoStub();
		const useCase = new CreateReminderUseCase(repository);

		const saved = await useCase.execute({
			userId: "u1",
			chatId: "c1",
			text: "a".repeat(REMINDER_MAX_TEXT_LENGTH),
			date: "2027-01-02",
			time: "12:00",
			timezone: "UTC",
			now: baseNow,
		});

		assert.equal(saved.text.length, REMINDER_MAX_TEXT_LENGTH);
		assert.equal(created.length, 1);
	});

	it("allows reminders within 60s past tolerance (clock skew / LLM latency) and rejects older ones", async () => {
		const { repository } = createRepoStub();
		const useCase = new CreateReminderUseCase(repository);

		// 30s before now -> accepted
		const tolerated = await useCase.execute({
			userId: "u1",
			chatId: "c1",
			text: "Срочно",
			date: "2027-01-01",
			time: "10:00",
			timezone: "UTC",
			now: new Date("2027-01-01T10:00:30.000Z"),
		});
		assert.equal(tolerated.text, "Срочно");

		// 2m before now -> rejected
		await assert.rejects(
			() =>
				useCase.execute({
					userId: "u1",
					chatId: "c1",
					text: "Слишком поздно",
					date: "2027-01-01",
					time: "09:58",
					timezone: "UTC",
					now: baseNow,
				}),
			/уже в прошлом/,
		);
	});

	it("rejects date-only reminder when default 09:00 time has already passed", async () => {
		const { repository } = createRepoStub();
		const useCase = new CreateReminderUseCase(repository);

		await assert.rejects(
			() =>
				useCase.execute({
					userId: "u1",
					chatId: "c1",
					text: "Сегодня без времени",
					date: "2027-01-01",
					time: null,
					timezone: "UTC",
					now: baseNow,
				}),
			/Время по умолчанию/,
		);
	});
});
