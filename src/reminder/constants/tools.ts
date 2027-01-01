import { GeminiFunctionTool } from "@/gemini/types";

export const REMINDER_TOOL_NAMES = {
	CREATE_REMINDER: "create_reminder",
	LIST_REMINDERS: "list_reminders",
	CANCEL_REMINDER: "cancel_reminder",
} as const;

export const REMINDER_TOOLS: GeminiFunctionTool[] = [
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
						"Дата напоминания в формате YYYY-MM-DD в локальном часовом поясе пользователя.",
				},
				time: {
					type: "string",
					description:
						"Время напоминания в 24-часовом формате HH:MM в локальном часовом поясе пользователя. Не передавай это поле, если пользователь указал только дату/день без конкретного времени.",
				},
			},
			required: ["text", "date"],
		},
	},
	{
		type: "function",
		name: REMINDER_TOOL_NAMES.LIST_REMINDERS,
		description: "Возвращает список активных запланированных напоминаний пользователя.",
		parameters: { type: "object", properties: {} },
	},
	{
		type: "function",
		name: REMINDER_TOOL_NAMES.CANCEL_REMINDER,
		description: "Отменяет активное напоминание пользователя по его идентификатору.",
		parameters: {
			type: "object",
			properties: {
				reminder_id: {
					type: "string",
					description: "Идентификатор напоминания (UUID), полученный из list_reminders.",
				},
			},
			required: ["reminder_id"],
		},
	},
];
