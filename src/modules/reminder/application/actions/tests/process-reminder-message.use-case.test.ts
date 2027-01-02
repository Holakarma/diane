import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	LlmApiKeyValidatorPort,
	LlmChatWithToolsOptions,
	LlmToolChatPort,
	LlmToolExecutionResult,
} from "@/shared";
import { REMINDER_TOOL_NAMES } from "../../../constants";
import {
	CreateReminderRecord,
	ReminderEntity,
	ReminderRepository,
	UpdateReminderRecord,
} from "../../../domain";
import {
	CancelReminderUseCase,
	CreateReminderUseCase,
	UpdateReminderUseCase,
} from "../../commands";
import { ListPendingRemindersUseCase } from "../../queries";
import { ProcessReminderMessageUseCase } from "../process-reminder-message.use-case";

class FakeApiKeyValidator extends LlmApiKeyValidatorPort {
	public readonly checkedUsers: string[] = [];

	constructor(private readonly errorToThrow?: Error) {
		super();
	}

	async ensureValidKey(userId: string): Promise<void> {
		this.checkedUsers.push(userId);
		if (this.errorToThrow) {
			throw this.errorToThrow;
		}
	}
}

class InMemoryReminderRepo extends ReminderRepository {
	public readonly items: ReminderEntity[] = [];

	async findById(id: string): Promise<ReminderEntity | null> {
		return this.items.find((item) => item.id === id) ?? null;
	}

	async findByIdWithTimezone(id: string) {
		const item = await this.findById(id);
		return item ? { ...item, userTimezone: "Europe/Moscow" } : null;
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

	async updatePending(data: UpdateReminderRecord): Promise<ReminderEntity | null> {
		const target = this.items.find(
			(item) =>
				item.id === data.reminderId &&
				item.userId === data.userId &&
				item.status === "PENDING",
		);
		if (!target) return null;
		target.text = data.text;
		target.remindAt = data.remindAt;
		target.nextAttemptAt = data.remindAt;
		target.hasTime = data.hasTime;
		target.recurrence = data.recurrence;
		target.attempts = 0;
		target.lockedAt = null;
		target.error = null;
		return { ...target };
	}

	async linkMessage(): Promise<void> {}

	async findByMessage(): Promise<ReminderEntity[]> {
		return [];
	}

	async listPending(userId: string): Promise<ReminderEntity[]> {
		return this.items.filter((item) => item.userId === userId && item.status === "PENDING");
	}

	async listFailed(): Promise<ReminderEntity[]> {
		return [];
	}

	async cancelPending(userId: string, reminderId: string): Promise<boolean> {
		const target = this.items.find(
			(item) => item.id === reminderId && item.userId === userId && item.status === "PENDING",
		);
		if (!target) return false;
		target.status = "CANCELLED";
		return true;
	}

	async retryFailedForUser(): Promise<number> {
		return 0;
	}

	async claimDueReminders() {
		return [];
	}

	async markSent(): Promise<void> {}

	async rescheduleNextOccurrence(): Promise<boolean> {
		return false;
	}

	async scheduleRetry(): Promise<void> {}

	async markFailed(): Promise<void> {}

	async recoverStuckProcessing(): Promise<number> {
		return 0;
	}
}

describe("ProcessReminderMessageUseCase", () => {
	it("creates recurring reminders via create_recurring_reminder tool and returns schedule + next occurrence", async () => {
		const repo = new InMemoryReminderRepo();
		const toolResults: LlmToolExecutionResult[] = [];

		const fakeLlm: LlmToolChatPort = {
			chatWithTools: async (_userId: string, options: LlmChatWithToolsOptions) => {
				toolResults.push(
					await options.executeTool(REMINDER_TOOL_NAMES.CREATE_RECURRING_REMINDER, {
						text: "Выпить железо",
						frequency: "WEEKLY",
						days_of_week: [4],
						time: "09:00",
					}),
				);
				toolResults.push(
					await options.executeTool(REMINDER_TOOL_NAMES.CREATE_RECURRING_REMINDER, {
						text: "Дать кошке витамины",
						frequency: "DAILY",
						time: "20:00",
					}),
				);
				toolResults.push(await options.executeTool(REMINDER_TOOL_NAMES.LIST_REMINDERS, {}));

				return { text: "Регулярные напоминания созданы.", toolCalls: [] };
			},
		};

		const useCase = new ProcessReminderMessageUseCase(
			new FakeApiKeyValidator(),
			fakeLlm,
			new CreateReminderUseCase(repo),
			new UpdateReminderUseCase(repo),
			new ListPendingRemindersUseCase(repo),
			new CancelReminderUseCase(repo),
		);

		// Friday 2027-01-01 21:30 MSK (18:30Z)
		const reply = await useCase.execute(
			{ id: "u1", timezone: "Europe/Moscow" },
			"chat-1",
			"напоминай каждый четверг выпить железо",
			{ now: new Date("2027-01-01T18:30:00.000Z") },
		);

		assert.deepEqual(reply.affectedReminderIds, ["rem-1", "rem-2"]);
		assert.equal(repo.items.length, 2);

		// First: Thursday 2027-01-07 09:00 MSK = 06:00Z
		assert.equal(repo.items[0].remindAt.toISOString(), "2027-01-07T06:00:00.000Z");
		assert.deepEqual(repo.items[0].recurrence, {
			frequency: "WEEKLY",
			interval: 1,
			daysOfWeek: [4],
			dayOfMonth: null,
			month: null,
			time: "09:00",
		});
		assert.deepEqual(toolResults[0].result, {
			id: "rem-1",
			text: "Выпить железо",
			isRecurring: true,
			schedule: "каждый четверг в 09:00",
			nextScheduledFor: "07.01.2027 в 09:00",
			timezone: "Europe/Moscow",
		});

		// Second: 21:30 MSK already past 20:00 -> next day 2027-01-02 20:00 MSK = 17:00Z
		assert.equal(repo.items[1].remindAt.toISOString(), "2027-01-02T17:00:00.000Z");
		assert.deepEqual(toolResults[1].result, {
			id: "rem-2",
			text: "Дать кошке витамины",
			isRecurring: true,
			schedule: "каждый день в 20:00",
			nextScheduledFor: "02.01.2027 в 20:00",
			timezone: "Europe/Moscow",
		});

		// List includes recurring metadata
		assert.deepEqual(toolResults[2].result, {
			count: 2,
			reminders: [
				{
					id: "rem-1",
					text: "Выпить железо",
					isRecurring: true,
					schedule: "каждый четверг в 09:00",
					scheduledFor: "07.01.2027 в 09:00",
				},
				{
					id: "rem-2",
					text: "Дать кошке витамины",
					isRecurring: true,
					schedule: "каждый день в 20:00",
					scheduledFor: "02.01.2027 в 20:00",
				},
			],
		});
	});

	it("injects linked reminder reply context into system instruction and updates reminder in place via update_reminder", async () => {
		const repo = new InMemoryReminderRepo();
		const created = await repo.create({
			userId: "u1",
			chatId: "chat-1",
			text: "Купить молоко",
			remindAt: new Date("2027-01-02T16:00:00.000Z"),
			hasTime: true,
			recurrence: null,
		});

		let capturedSystemInstruction = "";
		let updateResult: LlmToolExecutionResult | null = null;

		const fakeLlm: LlmToolChatPort = {
			chatWithTools: async (_userId: string, options: LlmChatWithToolsOptions) => {
				capturedSystemInstruction = options.systemInstruction;
				updateResult = await options.executeTool(REMINDER_TOOL_NAMES.UPDATE_REMINDER, {
					reminder_id: created.id,
					mode: "RECURRING",
					frequency: "DAILY",
					time: "10:00",
				});
				return {
					text: "Обновил: каждый день в 10:00. Подходит такой вариант?",
					toolCalls: [],
				};
			},
		};

		const useCase = new ProcessReminderMessageUseCase(
			new FakeApiKeyValidator(),
			fakeLlm,
			new CreateReminderUseCase(repo),
			new UpdateReminderUseCase(repo),
			new ListPendingRemindersUseCase(repo),
			new CancelReminderUseCase(repo),
		);

		// Saturday 2027-01-02 12:00 MSK = 09:00Z
		const reply = await useCase.execute(
			{ id: "u1", timezone: "Europe/Moscow" },
			"chat-1",
			"нет, сделай каждый день в 10 утра",
			{
				now: new Date("2027-01-02T09:00:00.000Z"),
				replyContext: {
					replyToMessageId: "100",
					replyToMessageText: "Поставил разовое напоминание на 19:00. Подходит?",
					linkedReminders: [created],
				},
			},
		);

		assert.match(capturedSystemInstruction, new RegExp(created.id));
		assert.match(capturedSystemInstruction, /Купить молоко/);
		assert.equal(repo.items.length, 1);
		assert.equal(repo.items[0]?.recurrence?.frequency, "DAILY");
		assert.equal(repo.items[0]?.recurrence?.time, "10:00");
		assert.deepEqual(reply.affectedReminderIds, [created.id]);
		assert.deepEqual(updateResult, {
			result: {
				id: created.id,
				text: "Купить молоко",
				isRecurring: true,
				schedule: "каждый день в 10:00",
				scheduledFor: "03.01.2027 в 10:00",
				hasExactTime: true,
				timezone: "Europe/Moscow",
			},
		});
	});

	it("injects active reminders into system instruction on plain messages and executes edit or delete without creating duplicates", async () => {
		const repo = new InMemoryReminderRepo();
		const first = await repo.create({
			userId: "u1",
			chatId: "chat-1",
			text: "Созвон с командой",
			remindAt: new Date("2027-01-03T12:00:00.000Z"),
			hasTime: true,
			recurrence: null,
		});
		first.createdAt = new Date("2027-01-02T08:00:00.000Z");

		const second = await repo.create({
			userId: "u1",
			chatId: "chat-1",
			text: "Купить молоко",
			remindAt: new Date("2027-01-02T16:00:00.000Z"),
			hasTime: true,
			recurrence: null,
		});
		second.createdAt = new Date("2027-01-02T09:00:00.000Z");

		const capturedInstructions: string[] = [];

		// 1) Plain-message edit without reply context
		const editLlm: LlmToolChatPort = {
			chatWithTools: async (_userId: string, options: LlmChatWithToolsOptions) => {
				capturedInstructions.push(options.systemInstruction);
				await options.executeTool(REMINDER_TOOL_NAMES.UPDATE_REMINDER, {
					reminder_id: first.id,
					time: "16:30",
				});
				return {
					text: "Перенёс «Созвон с командой» на 03.01.2027 в 16:30. Подходит?",
					toolCalls: [],
				};
			},
		};

		const editUseCase = new ProcessReminderMessageUseCase(
			new FakeApiKeyValidator(),
			editLlm,
			new CreateReminderUseCase(repo),
			new UpdateReminderUseCase(repo),
			new ListPendingRemindersUseCase(repo),
			new CancelReminderUseCase(repo),
		);

		const editReply = await editUseCase.execute(
			{ id: "u1", timezone: "Europe/Moscow" },
			"chat-1",
			"созвон перенесли на 16:30",
			{ now: new Date("2027-01-02T09:30:00.000Z") },
		);

		assert.match(capturedInstructions[0] ?? "", /Действующие \(активные\) напоминания/);
		assert.match(capturedInstructions[0] ?? "", new RegExp(first.id));
		assert.match(capturedInstructions[0] ?? "", /Купить молоко.*создано последним/);
		assert.equal(repo.items.length, 2);
		assert.equal(repo.items[0]?.remindAt.toISOString(), "2027-01-03T13:30:00.000Z");
		assert.deepEqual(editReply.affectedReminderIds, [first.id]);

		// 2) Plain-message delete without reply context
		const deleteLlm: LlmToolChatPort = {
			chatWithTools: async (_userId: string, options: LlmChatWithToolsOptions) => {
				capturedInstructions.push(options.systemInstruction);
				await options.executeTool(REMINDER_TOOL_NAMES.CANCEL_REMINDER, {
					reminder_id: second.id,
				});
				return { text: "Удалил напоминание «Купить молоко».", toolCalls: [] };
			},
		};

		const deleteUseCase = new ProcessReminderMessageUseCase(
			new FakeApiKeyValidator(),
			deleteLlm,
			new CreateReminderUseCase(repo),
			new UpdateReminderUseCase(repo),
			new ListPendingRemindersUseCase(repo),
			new CancelReminderUseCase(repo),
		);

		const deleteReply = await deleteUseCase.execute(
			{ id: "u1", timezone: "Europe/Moscow" },
			"chat-1",
			"молоко я уже купил, убери",
			{ now: new Date("2027-01-02T09:35:00.000Z") },
		);

		assert.equal(repo.items[1]?.status, "CANCELLED");
		assert.deepEqual(deleteReply.affectedReminderIds, []);
	});
});
