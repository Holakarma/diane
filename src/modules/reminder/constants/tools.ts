import { LlmFunctionTool } from "@/shared";

export const REMINDER_TOOL_NAMES = {
	CREATE_REMINDER: "create_reminder",
	LIST_REMINDERS: "list_reminders",
	CANCEL_REMINDER: "cancel_reminder",
} as const;

export const REMINDER_TOOLS: LlmFunctionTool[] = [
	{
		type: "function",
		name: REMINDER_TOOL_NAMES.CREATE_REMINDER,
		description:
			"Создаёт напоминание пользователю на указанную дату и (опционально) время в его локальном часовом поясе. Вызывай эту функцию только когда понятно, о чём напомнить и в какой день нужно отправить напоминание.",
		parameters: {
			type: "object",
			properties: {
				text: {
					type: "string",
					description:
						"Краткий и понятный текст того, о чём нужно напомнить пользователю.",
				},
				date: {
					type: "string",
					description:
						"Дата напоминания в локальном часовом поясе пользователя в формате YYYY-MM-DD.",
				},
				time: {
					type: "string",
					description:
						"Необязательное время в 24-часовом формате HH:MM в локальном часовом поясе пользователя. Не передавай это поле, если пользователь не указал конкретное время.",
				},
			},
			required: ["text", "date"],
		},
	},
	{
		type: "function",
		name: REMINDER_TOOL_NAMES.LIST_REMINDERS,
		description:
			"Возвращает список всех активных (ожидающих отправки) напоминаний пользователя.",
		parameters: { type: "object", properties: {} },
	},
	{
		type: "function",
		name: REMINDER_TOOL_NAMES.CANCEL_REMINDER,
		description:
			"Отменяет активное напоминание по его ID. Если ID неизвестен, сначала вызови list_reminders.",
		parameters: {
			type: "object",
			properties: {
				reminder_id: {
					type: "string",
					description: "UUID напоминания, полученный из list_reminders.",
				},
			},
			required: ["reminder_id"],
		},
	},
];
