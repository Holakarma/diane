import { Injectable } from "@nestjs/common";
import {
	HasLlmApiKeyValidator,
	LlmApiKeyValidatorPort,
	LlmToolChatPort,
	LlmToolExecutionResult,
	normalizeTimeZone,
	RequireValidApiKey,
} from "@/shared";
import { REMINDER_TOOL_NAMES, REMINDER_TOOLS } from "../../constants";
import { RecurrenceFrequency, ReminderEntity } from "../../domain";
import { buildReminderSystemInstruction } from "../../helpers";
import { formatRecurrenceSchedule, formatReminderDateTime } from "../../utils";
import { CancelReminderUseCase, CreateReminderUseCase, UpdateReminderUseCase } from "../commands";
import {
	ProcessReminderMessageOptions,
	ReminderAssistantReply,
	ReminderScheduleMode,
	ReminderUserContext,
} from "../dto";
import { ListPendingRemindersUseCase } from "../queries";

interface ToolExecutionContext {
	userId: string;
	chatId: string;
	timezone: string;
	now: Date;
	args: Record<string, unknown>;
	createdOrUpdatedIds: Set<string>;
	cancelledIds: Set<string>;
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

const readOptionalMode = (value: unknown): ReminderScheduleMode | undefined => {
	if (typeof value !== "string") {
		return undefined;
	}
	const normalized = value.trim().toUpperCase();
	if (normalized === "ONE_TIME" || normalized === "RECURRING") {
		return normalized;
	}
	return undefined;
};

@Injectable()
export class ProcessReminderMessageUseCase implements HasLlmApiKeyValidator {
	private readonly toolHandlers: Record<string, ToolHandler>;

	constructor(
		readonly apiKeyValidator: LlmApiKeyValidatorPort,
		private readonly llmToolChat: LlmToolChatPort,
		private readonly createReminderUseCase: CreateReminderUseCase,
		private readonly updateReminderUseCase: UpdateReminderUseCase,
		private readonly listPendingRemindersUseCase: ListPendingRemindersUseCase,
		private readonly cancelReminderUseCase: CancelReminderUseCase,
	) {
		this.toolHandlers = {
			[REMINDER_TOOL_NAMES.CREATE_REMINDER]: (ctx) => this.handleCreateReminder(ctx),
			[REMINDER_TOOL_NAMES.CREATE_RECURRING_REMINDER]: (ctx) =>
				this.handleCreateRecurringReminder(ctx),
			[REMINDER_TOOL_NAMES.UPDATE_REMINDER]: (ctx) => this.handleUpdateReminder(ctx),
			[REMINDER_TOOL_NAMES.LIST_REMINDERS]: (ctx) => this.handleListReminders(ctx),
			[REMINDER_TOOL_NAMES.CANCEL_REMINDER]: (ctx) => this.handleCancelReminder(ctx),
		};
	}

	@RequireValidApiKey((user: ReminderUserContext) => user.id)
	async execute(
		user: ReminderUserContext,
		chatId: string,
		message: string,
		options?: ProcessReminderMessageOptions,
	): Promise<ReminderAssistantReply> {
		const now = options?.now ?? new Date();
		const timezone = normalizeTimeZone(user.timezone);
		const hasLinkedReminders = Boolean(options?.replyContext?.linkedReminders?.length);
		const activeReminders = hasLinkedReminders
			? undefined
			: (options?.activeReminders ??
				(await this.listPendingRemindersUseCase.execute(user.id)));
		const systemInstruction = buildReminderSystemInstruction(now, timezone, {
			replyContext: options?.replyContext,
			activeReminders,
		});
		const createdOrUpdatedIds = new Set<string>();
		const cancelledIds = new Set<string>();

		const response = await this.llmToolChat.chatWithTools(user.id, {
			input: message,
			systemInstruction,
			tools: REMINDER_TOOLS,
			executeTool: (name, args) =>
				this.executeTool(name, {
					userId: user.id,
					chatId,
					timezone,
					now,
					args,
					createdOrUpdatedIds,
					cancelledIds,
				}),
		});

		const affectedReminderIds = this.resolveAffectedReminderIds(
			createdOrUpdatedIds,
			cancelledIds,
			options?.replyContext?.linkedReminders,
		);

		return { text: response.text || "Готово.", affectedReminderIds };
	}

	private resolveAffectedReminderIds(
		createdOrUpdatedIds: Set<string>,
		cancelledIds: Set<string>,
		linkedReminders?: ReminderEntity[],
	): string[] {
		const activeCreatedOrUpdated = Array.from(createdOrUpdatedIds).filter(
			(id) => !cancelledIds.has(id),
		);
		if (activeCreatedOrUpdated.length > 0) {
			return activeCreatedOrUpdated;
		}

		if (!linkedReminders?.length) {
			return [];
		}

		return linkedReminders
			.filter((item) => item.status === "PENDING" && !cancelledIds.has(item.id))
			.map((item) => item.id);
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
		ctx.createdOrUpdatedIds.add(reminder.id);

		return {
			result: {
				id: reminder.id,
				text: reminder.text,
				isRecurring: false,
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
		ctx.createdOrUpdatedIds.add(reminder.id);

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

	private async handleUpdateReminder(ctx: ToolExecutionContext): Promise<LlmToolExecutionResult> {
		const reminderId =
			typeof ctx.args.reminder_id === "string" ? ctx.args.reminder_id.trim() : "";
		if (!reminderId) {
			return { result: { error: "Не передан reminder_id." }, isError: true };
		}

		const frequency =
			typeof ctx.args.frequency === "string" && ctx.args.frequency.trim()
				? (ctx.args.frequency.trim() as RecurrenceFrequency)
				: null;

		const updated = await this.updateReminderUseCase.execute({
			userId: ctx.userId,
			reminderId,
			text: typeof ctx.args.text === "string" ? ctx.args.text : undefined,
			mode: readOptionalMode(ctx.args.mode),
			date: typeof ctx.args.date === "string" ? ctx.args.date : undefined,
			time: typeof ctx.args.time === "string" ? ctx.args.time : undefined,
			timezone: ctx.timezone,
			recurrence: frequency
				? {
						frequency,
						interval: readOptionalNumber(ctx.args.interval),
						daysOfWeek: readOptionalNumberArray(ctx.args.days_of_week),
						dayOfMonth: readOptionalNumber(ctx.args.day_of_month),
						month: readOptionalNumber(ctx.args.month),
					}
				: undefined,
			now: ctx.now,
		});

		if (!updated) {
			return {
				result: {
					error: "Активное напоминание с таким ID не найдено (возможно, оно уже отправлено или отменено).",
				},
				isError: true,
			};
		}

		ctx.createdOrUpdatedIds.add(updated.id);

		return {
			result: {
				id: updated.id,
				text: updated.text,
				isRecurring: updated.recurrence !== null,
				schedule: updated.recurrence ? formatRecurrenceSchedule(updated.recurrence) : null,
				scheduledFor: formatReminderDateTime(
					updated.remindAt,
					ctx.timezone,
					updated.hasTime,
				),
				hasExactTime: updated.hasTime,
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

		ctx.cancelledIds.add(reminderId);
		return { result: { cancelled: true, id: reminderId } };
	}
}
