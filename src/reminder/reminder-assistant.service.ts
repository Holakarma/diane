import { Injectable } from "@nestjs/common";
import { formatReminderDateTime, normalizeTimeZone } from "@/common";
import { GeminiService } from "@/gemini/gemini.service";
import { GeminiToolExecutionResult } from "@/gemini/types";
import { User } from "../../generated/prisma/client";
import { REMINDER_TOOL_NAMES, REMINDER_TOOLS } from "./constants";
import { buildReminderSystemInstruction } from "./helpers";
import { ReminderService } from "./reminder.service";
import { ReminderAssistantReply } from "./types";

@Injectable()
export class ReminderAssistantService {
	constructor(
		private readonly geminiService: GeminiService,
		private readonly reminderService: ReminderService,
	) {}

	async processMessage(
		user: Pick<User, "id" | "timezone">,
		chatId: string,
		message: string,
		now: Date = new Date(),
	): Promise<ReminderAssistantReply> {
		const timezone = normalizeTimeZone(user.timezone);
		const systemInstruction = buildReminderSystemInstruction(now, timezone);

		const response = await this.geminiService.chatWithTools(user.id, {
			input: message,
			systemInstruction,
			tools: REMINDER_TOOLS,
			executeTool: (name, args) =>
				this.executeTool(user.id, chatId, timezone, now, name, args),
		});

		if (!response) {
			return {
				hasApiKey: false,
				text: "Сначала привяжите Gemini API ключ: /gemini_connect <api_key>",
			};
		}

		return { hasApiKey: true, text: response.text || "Готово." };
	}

	private async executeTool(
		userId: string,
		chatId: string,
		timezone: string,
		now: Date,
		name: string,
		args: Record<string, unknown>,
	): Promise<GeminiToolExecutionResult> {
		switch (name) {
			case REMINDER_TOOL_NAMES.CREATE_REMINDER:
				return this.handleCreateReminder(userId, chatId, timezone, now, args);
			case REMINDER_TOOL_NAMES.LIST_REMINDERS:
				return this.handleListReminders(userId, timezone);
			case REMINDER_TOOL_NAMES.CANCEL_REMINDER:
				return this.handleCancelReminder(userId, args);
			default:
				return { result: { error: `Неизвестная функция: ${name}` }, isError: true };
		}
	}

	private async handleCreateReminder(
		userId: string,
		chatId: string,
		timezone: string,
		now: Date,
		args: Record<string, unknown>,
	): Promise<GeminiToolExecutionResult> {
		const text = typeof args.text === "string" ? args.text : "";
		const date = typeof args.date === "string" ? args.date : "";
		const time = typeof args.time === "string" ? args.time : null;

		const reminder = await this.reminderService.create({
			userId,
			chatId,
			text,
			date,
			time,
			timezone,
			now,
		});

		return {
			result: {
				id: reminder.id,
				text: reminder.text,
				scheduledFor: formatReminderDateTime(reminder.remindAt, timezone, reminder.hasTime),
				hasExactTime: reminder.hasTime,
				timezone,
			},
		};
	}

	private async handleListReminders(
		userId: string,
		timezone: string,
	): Promise<GeminiToolExecutionResult> {
		const reminders = await this.reminderService.listPending(userId);
		return {
			result: {
				count: reminders.length,
				reminders: reminders.map((item) => ({
					id: item.id,
					text: item.text,
					scheduledFor: formatReminderDateTime(item.remindAt, timezone, item.hasTime),
				})),
			},
		};
	}

	private async handleCancelReminder(
		userId: string,
		args: Record<string, unknown>,
	): Promise<GeminiToolExecutionResult> {
		const reminderId = typeof args.reminder_id === "string" ? args.reminder_id.trim() : "";
		if (!reminderId) {
			return { result: { error: "Не передан reminder_id." }, isError: true };
		}

		const cancelled = await this.reminderService.cancel(userId, reminderId);
		if (!cancelled) {
			return {
				result: { error: "Активное напоминание с таким ID не найдено." },
				isError: true,
			};
		}

		return { result: { cancelled: true, id: reminderId } };
	}
}
