import { Injectable } from "@nestjs/common";
import { LlmToolChatPort, LlmToolExecutionResult, normalizeTimeZone } from "@/shared";
import { REMINDER_TOOL_NAMES, REMINDER_TOOLS } from "../../constants";
import { RecurrenceFrequency } from "../../domain";
import { buildReminderSystemInstruction } from "../../helpers";
import { formatRecurrenceSchedule, formatReminderDateTime } from "../../utils";
import { CancelReminderUseCase, CreateReminderUseCase } from "../commands";
import { ReminderAssistantReply, ReminderUserContext } from "../dto";
import { ListPendingRemindersUseCase } from "../queries";

interface ToolExecutionContext {
	userId: string;
	chatId: string;
	timezone: string;
	now: Date;
	args: Record<string, unknown>;
}

type ToolHandler = (ctx: ToolExecutionContext) => Promise<LlmToolExecutionResult>;

const readOptionalNumber = (value: unknown): number | null =>
	typeof value === "number" && Number.isFinite(value) ? value : null;

const readOptionalNumberArray = (value: unknown): number[] | null => {
	if (!Array.isArray(value)) {
		return null;
	}
	return value.map((item) => (typeof item === "number" ? item : Number.NaN));
};

@Injectable()
export class ProcessReminderMessageUseCase {
	private readonly toolHandlers: Record<string, ToolHandler>;

	constructor(
		private readonly llmToolChat: LlmToolChatPort,
		private readonly createReminderUseCase: CreateReminderUseCase,
		private readonly listPendingRemindersUseCase: ListPendingRemindersUseCase,
		private readonly cancelReminderUseCase: CancelReminderUseCase,
	) {
		this.toolHandlers = {
			[REMINDER_TOOL_NAMES.CREATE_REMINDER]: (ctx) => this.handleCreateReminder(ctx),
			[REMINDER_TOOL_NAMES.CREATE_RECURRING_REMINDER]: (ctx) =>
				this.handleCreateRecurringReminder(ctx),
			[REMINDER_TOOL_NAMES.LIST_REMINDERS]: (ctx) => this.handleListReminders(ctx),
			[REMINDER_TOOL_NAMES.CANCEL_REMINDER]: (ctx) => this.handleCancelReminder(ctx),
		};
	}

	async execute(
		user: ReminderUserContext,
		chatId: string,
		message: string,
		now: Date = new Date(),
	): Promise<ReminderAssistantReply> {
		const timezone = normalizeTimeZone(user.timezone);
		const systemInstruction = buildReminderSystemInstruction(now, timezone);

		const response = await this.llmToolChat.chatWithTools(user.id, {
			input: message,
			systemInstruction,
			tools: REMINDER_TOOLS,
			executeTool: (name, args) =>
				this.executeTool(name, { userId: user.id, chatId, timezone, now, args }),
		});

		if (!response) {
			return {
				hasApiKey: false,
				text: "⚠️ Сначала подключите Gemini API:\n/gemini_connect <api_key> [proxy_url]",
			};
		}

		return { hasApiKey: true, text: response.text || "Готово." };
	}

	private async executeTool(
		name: string,
		ctx: ToolExecutionContext,
	): Promise<LlmToolExecutionResult> {
		const handler = this.toolHandlers[name];
		if (!handler) {
			return { result: { error: `Неизвестная функция: ${name}` }, isError: true };
		}
		return handler(ctx);
	}

	private async handleCreateReminder(ctx: ToolExecutionContext): Promise<LlmToolExecutionResult> {
		const text = typeof ctx.args.text === "string" ? ctx.args.text : "";
		const date = typeof ctx.args.date === "string" ? ctx.args.date : "";
		const time = typeof ctx.args.time === "string" ? ctx.args.time : null;

		const reminder = await this.createReminderUseCase.execute({
			userId: ctx.userId,
			chatId: ctx.chatId,
			text,
			date,
			time,
			timezone: ctx.timezone,
			now: ctx.now,
		});

		return {
			result: {
				id: reminder.id,
				text: reminder.text,
				scheduledFor: formatReminderDateTime(
					reminder.remindAt,
					ctx.timezone,
					reminder.hasTime,
				),
				hasExactTime: reminder.hasTime,
				timezone: ctx.timezone,
			},
		};
	}

	private async handleCreateRecurringReminder(
		ctx: ToolExecutionContext,
	): Promise<LlmToolExecutionResult> {
		const text = typeof ctx.args.text === "string" ? ctx.args.text : "";
		const frequency = (
			typeof ctx.args.frequency === "string" ? ctx.args.frequency : ""
		) as RecurrenceFrequency;
		const time = typeof ctx.args.time === "string" ? ctx.args.time : null;
		const startDate = typeof ctx.args.start_date === "string" ? ctx.args.start_date : null;

		const reminder = await this.createReminderUseCase.execute({
			userId: ctx.userId,
			chatId: ctx.chatId,
			text,
			date: startDate,
			time,
			timezone: ctx.timezone,
			recurrence: {
				frequency,
				interval: readOptionalNumber(ctx.args.interval),
				daysOfWeek: readOptionalNumberArray(ctx.args.days_of_week),
				dayOfMonth: readOptionalNumber(ctx.args.day_of_month),
				month: readOptionalNumber(ctx.args.month),
			},
			now: ctx.now,
		});

		return {
			result: {
				id: reminder.id,
				text: reminder.text,
				isRecurring: true,
				schedule: reminder.recurrence
					? formatRecurrenceSchedule(reminder.recurrence)
					: null,
				nextScheduledFor: formatReminderDateTime(
					reminder.remindAt,
					ctx.timezone,
					reminder.hasTime,
				),
				timezone: ctx.timezone,
			},
		};
	}

	private async handleListReminders(ctx: ToolExecutionContext): Promise<LlmToolExecutionResult> {
		const reminders = await this.listPendingRemindersUseCase.execute(ctx.userId);
		return {
			result: {
				count: reminders.length,
				reminders: reminders.map((item) => ({
					id: item.id,
					text: item.text,
					isRecurring: item.recurrence !== null,
					schedule: item.recurrence ? formatRecurrenceSchedule(item.recurrence) : null,
					scheduledFor: formatReminderDateTime(item.remindAt, ctx.timezone, item.hasTime),
				})),
			},
		};
	}

	private async handleCancelReminder(ctx: ToolExecutionContext): Promise<LlmToolExecutionResult> {
		const reminderId =
			typeof ctx.args.reminder_id === "string" ? ctx.args.reminder_id.trim() : "";
		if (!reminderId) {
			return { result: { error: "Не передан reminder_id." }, isError: true };
		}

		const cancelled = await this.cancelReminderUseCase.execute(ctx.userId, reminderId);
		if (!cancelled) {
			return {
				result: { error: "Активное напоминание с таким ID не найдено." },
				isError: true,
			};
		}

		return { result: { cancelled: true, id: reminderId } };
	}
}
