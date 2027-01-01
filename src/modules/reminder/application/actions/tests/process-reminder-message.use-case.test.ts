import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LlmChatWithToolsOptions, LlmToolChatPort, LlmToolExecutionResult } from "@/shared";
import { REMINDER_TOOL_NAMES } from "../../../constants";
import { CreateReminderRecord, ReminderEntity, ReminderRepository } from "../../../domain";
import { CancelReminderUseCase, CreateReminderUseCase } from "../../commands";
import { ListPendingRemindersUseCase } from "../../queries";
import { ProcessReminderMessageUseCase } from "../process-reminder-message.use-case";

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
			fakeLlm,
			new CreateReminderUseCase(repo),
			new ListPendingRemindersUseCase(repo),
			new CancelReminderUseCase(repo),
		);

		// Friday 2027-01-01 21:30 MSK (18:30Z)
		const reply = await useCase.execute(
			{ id: "u1", timezone: "Europe/Moscow" },
			"chat-1",
			"напоминай каждый четверг выпить железо",
			new Date("2027-01-01T18:30:00.000Z"),
		);

		assert.equal(reply.hasApiKey, true);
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
});
