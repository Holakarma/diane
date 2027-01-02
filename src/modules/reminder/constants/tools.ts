import { LlmFunctionTool } from "@/shared";

export const REMINDER_TOOL_NAMES = {
	CREATE_REMINDER: "create_reminder",
	CREATE_RECURRING_REMINDER: "create_recurring_reminder",
	UPDATE_REMINDER: "update_reminder",
	LIST_REMINDERS: "list_reminders",
	CANCEL_REMINDER: "cancel_reminder",
} as const;

export const REMINDER_TOOLS: LlmFunctionTool[] = [
	{
		type: "function",
		name: REMINDER_TOOL_NAMES.CREATE_REMINDER,
		description:
			"Создаёт разовое напоминание пользователю на указанную или подобранную по контексту дату и (опционально) время в его локальном часовом поясе. Вызывай эту функцию для НЕповторяющихся напоминаний — в том числе когда дата или время в сообщении отсутствуют или размыты и ты подбираешь их по смыслу задачи.",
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
						"Дата напоминания в локальном часовом поясе пользователя в формате YYYY-MM-DD (должна быть сегодня или в будущем).",
				},
				time: {
					type: "string",
					description:
						"Время в 24-часовом формате HH:MM в локальном часовом поясе пользователя. Если указана часть дня (утром/днём/вечером/перед сном) или понятен контекст задачи — подбери подходящее время HH:MM. Не передавай, только если указан просто день без контекста времени.",
				},
			},
			required: ["text", "date"],
		},
	},
	{
		type: "function",
		name: REMINDER_TOOL_NAMES.CREATE_RECURRING_REMINDER,
		description:
			"Создаёт повторяющееся (регулярное) напоминание по расписанию в локальном часовом поясе пользователя (ежедневное, еженедельное, ежемесячное или ежегодное). Вызывай эту функцию, когда пользователь просит напоминать регулярно/периодически или когда регулярность следует из контекста задачи (например, пить витамины/лекарства, делать зарядку).",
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
		name: REMINDER_TOOL_NAMES.UPDATE_REMINDER,
		description:
			"Изменяет существующее активное (PENDING) напоминание по его ID: текст, дату, время, периодичность, либо переводит его между разовым (ONE_TIME) и регулярным (RECURRING). Используй при любой корректировке действующего напоминания — как по обычному сообщению пользователя, так и при ответе реплаем на сообщение бота.",
		parameters: {
			type: "object",
			properties: {
				reminder_id: {
					type: "string",
					description:
						"UUID активного напоминания (из списка действующих напоминаний, из контекста реплая или из list_reminders).",
				},
				text: {
					type: "string",
					description:
						"Новый текст напоминания (передавай только если пользователь хочет изменить текст).",
				},
				mode: {
					type: "string",
					enum: ["ONE_TIME", "RECURRING"],
					description:
						"Целевой тип напоминания: ONE_TIME (разовое) или RECURRING (регулярное). Передавай явно при переключении между разовым и регулярным, либо не передавай, чтобы сохранить текущий тип.",
				},
				date: {
					type: "string",
					description:
						"Новая дата в формате YYYY-MM-DD (для разового — дата срабатывания; для регулярного — необязательная дата старта).",
				},
				time: {
					type: "string",
					description:
						"Новое время в 24-часовом формате HH:MM в локальном часовом поясе пользователя.",
				},
				frequency: {
					type: "string",
					enum: ["DAILY", "WEEKLY", "MONTHLY", "YEARLY"],
					description:
						"Новая периодичность для регулярного напоминания. Если задаёшь frequency — передай и нужные поля (interval, days_of_week, day_of_month, month).",
				},
				interval: {
					type: "integer",
					description: "Шаг повторения (целое число >= 1, по умолчанию 1).",
				},
				days_of_week: {
					type: "array",
					items: { type: "integer" },
					description: "Дни недели для frequency=WEEKLY в формате ISO (1=пн..7=вс).",
				},
				day_of_month: {
					type: "integer",
					description: "Число месяца (1..31) для frequency=MONTHLY или YEARLY.",
				},
				month: {
					type: "integer",
					description: "Номер месяца (1..12) для frequency=YEARLY.",
				},
			},
			required: ["reminder_id"],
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
			"Отменяет (удаляет) активное разовое или регулярное напоминание по его ID (для регулярного прекращает все будущие повторения). Используй ID из списка действующих напоминаний, контекста реплая или вызови list_reminders.",
		parameters: {
			type: "object",
			properties: {
				reminder_id: {
					type: "string",
					description:
						"UUID напоминания из списка действующих напоминаний, контекста реплая или list_reminders.",
				},
			},
			required: ["reminder_id"],
		},
	},
];
