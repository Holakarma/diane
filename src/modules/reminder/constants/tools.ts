import { LlmFunctionTool } from "@/shared";

export const REMINDER_TOOL_NAMES = {
	CREATE_REMINDER: "create_reminder",
	CREATE_RECURRING_REMINDER: "create_recurring_reminder",
	LIST_REMINDERS: "list_reminders",
	CANCEL_REMINDER: "cancel_reminder",
} as const;

export const REMINDER_TOOLS: LlmFunctionTool[] = [
	{
		type: "function",
		name: REMINDER_TOOL_NAMES.CREATE_REMINDER,
		description:
			"Создаёт разовое напоминание пользователю на указанную дату и (опционально) время в его локальном часовом поясе. Вызывай эту функцию только для НЕповторяющихся напоминаний, когда понятны текст и дата.",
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
						"Необязательное время в 24-часовом формате HH:MM в локальном часовом поясе пользователя. Если указана часть дня (утром/днём/вечером/перед сном) или понятен контекст задачи — подбери подходящее время HH:MM. Не передавай, только если указан просто день без контекста времени.",
				},
			},
			required: ["text", "date"],
		},
	},
	{
		type: "function",
		name: REMINDER_TOOL_NAMES.CREATE_RECURRING_REMINDER,
		description:
			"Создаёт повторяющееся (регулярное) напоминание по расписанию в локальном часовом поясе пользователя (ежедневное, еженедельное, ежемесячное или ежегодное). Вызывай эту функцию, когда пользователь просит напоминать регулярно/периодически.",
		parameters: {
			type: "object",
			properties: {
				text: {
					type: "string",
					description:
						"Краткий и понятный текст того, о чём нужно напоминать пользователю (без слов про расписание вроде «каждый четверг»).",
				},
				frequency: {
					type: "string",
					enum: ["DAILY", "WEEKLY", "MONTHLY", "YEARLY"],
					description:
						"Периодичность повторения: DAILY (каждый день / каждые N дней), WEEKLY (по дням недели / каждые N недель), MONTHLY (число месяца), YEARLY (дата раз в год).",
				},
				time: {
					type: "string",
					description:
						"Время отправки напоминания в 24-часовом формате HH:MM в локальном часовом поясе пользователя. Если пользователь не назвал точные часы и минуты, ОБЯЗАТЕЛЬНО выведи естественное время из контекста задачи и части дня (например, утро/витамины/железо — 09:00, день/обед — 13:00, вечер/уход за питомцем вечером — 20:00, перед сном — 22:00).",
				},
				interval: {
					type: "integer",
					description:
						"Шаг повторения (целое число >= 1, по умолчанию 1). Например: 2 для «через день» (DAILY) или «раз в две недели» (WEEKLY).",
				},
				days_of_week: {
					type: "array",
					items: { type: "integer" },
					description:
						"Дни недели для frequency=WEEKLY в формате ISO: 1=понедельник, 2=вторник, 3=среда, 4=четверг, 5=пятница, 6=суббота, 7=воскресенье. Например: [4] для каждого четверга, [1,2,3,4,5] для будней, [6,7] для выходных.",
				},
				day_of_month: {
					type: "integer",
					description: "Число месяца (1..31) для frequency=MONTHLY или YEARLY.",
				},
				month: {
					type: "integer",
					description: "Номер месяца (1..12) для frequency=YEARLY.",
				},
				start_date: {
					type: "string",
					description:
						"Необязательная дата начала в формате YYYY-MM-DD. Передавай ТОЛЬКО если пользователь явно указал, с какой даты начать (например «с 15 января»). Иначе не передавай — система сама вычислит ближайшее срабатывание.",
				},
			},
			required: ["text", "frequency", "time"],
		},
	},
	{
		type: "function",
		name: REMINDER_TOOL_NAMES.LIST_REMINDERS,
		description:
			"Возвращает список всех активных (ожидающих отправки) разовых и регулярных напоминаний пользователя.",
		parameters: { type: "object", properties: {} },
	},
	{
		type: "function",
		name: REMINDER_TOOL_NAMES.CANCEL_REMINDER,
		description:
			"Отменяет активное разовое или регулярное напоминание по его ID (для регулярного прекращает все будущие повторения). Если ID неизвестен, сначала вызови list_reminders.",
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
