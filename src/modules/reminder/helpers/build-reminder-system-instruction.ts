import { formatNowInTimeZone } from "@/shared";
import {
	DEFAULT_REMINDER_TIME,
	REMINDER_PROMPT_CONTEXT_LIMIT,
	REMINDER_TOOL_NAMES,
} from "../constants";
import { ReminderEntity, ReminderReplyContext } from "../domain";
import { formatRecurrenceSchedule, formatReminderDateTime } from "../utils";

export interface ReminderPromptContext {
	replyContext?: ReminderReplyContext;
	activeReminders?: ReminderEntity[];
}

const formatReminderContextLine = (
	reminder: ReminderEntity,
	timezone: string,
	options?: { includeStatus?: boolean; isLatestCreated?: boolean },
): string => {
	const scheduleLabel = reminder.recurrence
		? `регулярное (${formatRecurrenceSchedule(reminder.recurrence)})`
		: "разовое";
	const scheduledFor = formatReminderDateTime(reminder.remindAt, timezone, reminder.hasTime);
	const parts = [`ID: ${reminder.id}`];
	if (options?.includeStatus) {
		parts.push(`статус: ${reminder.status}`);
	}
	parts.push(
		`текст: "${reminder.text}"`,
		`регулярность: ${scheduleLabel}`,
		`ближайшее срабатывание: ${scheduledFor}`,
	);
	if (options?.isLatestCreated) {
		parts.push("создано последним");
	}
	return `- ${parts.join(" | ")}`;
};

const findLatestCreatedReminderId = (reminders: ReminderEntity[]): string | null => {
	if (reminders.length < 2) {
		return null;
	}
	let latest = reminders[0];
	for (let i = 1; i < reminders.length; i++) {
		if (reminders[i].createdAt.getTime() > latest.createdAt.getTime()) {
			latest = reminders[i];
		}
	}
	return latest.id;
};

const buildReplyContextSection = (
	timezone: string,
	replyContext?: ReminderReplyContext,
): string[] => {
	const hasLinked = Boolean(replyContext?.linkedReminders?.length);
	const hasReplyText = Boolean(replyContext?.replyToMessageText?.trim());
	if (!hasLinked && !hasReplyText) {
		return [];
	}

	const lines: string[] = ["", "Контекст ответа пользователя (реплай на сообщение):"];
	if (hasReplyText && replyContext?.replyToMessageText) {
		lines.push(`Текст исходного сообщения: "${replyContext.replyToMessageText.trim()}"`);
	}

	if (hasLinked && replyContext?.linkedReminders) {
		lines.push("Привязанные к этому сообщению напоминания:");
		for (const reminder of replyContext.linkedReminders) {
			lines.push(formatReminderContextLine(reminder, timezone, { includeStatus: true }));
		}
		lines.push(
			`Пользователь отвечает реплаем именно на это сообщение о напоминании. Если он просит что-то поменять — измени соответствующее напоминание через ${REMINDER_TOOL_NAMES.UPDATE_REMINDER} (или отмени через ${REMINDER_TOOL_NAMES.CANCEL_REMINDER}), НЕ создавай дубликат. Если пользователь просто подтверждает, что вариант подходит — ничего не меняй.`,
		);
	}

	return lines;
};

const buildActiveRemindersSection = (
	timezone: string,
	activeReminders?: ReminderEntity[],
	hasLinkedReminders = false,
): string[] => {
	if (hasLinkedReminders || activeReminders === undefined) {
		return [];
	}

	if (activeReminders.length === 0) {
		return ["", "У пользователя сейчас нет действующих (активных) напоминаний."];
	}

	const visible = activeReminders.slice(0, REMINDER_PROMPT_CONTEXT_LIMIT);
	const latestId = findLatestCreatedReminderId(activeReminders);
	const lines: string[] = ["", "Действующие (активные) напоминания пользователя:"];
	for (const reminder of visible) {
		lines.push(
			formatReminderContextLine(reminder, timezone, {
				isLatestCreated: reminder.id === latestId,
			}),
		);
	}

	if (activeReminders.length > visible.length) {
		lines.push(
			`(Показано ${visible.length} из ${activeReminders.length} активных напоминаний; если нужное не видно выше, вызови ${REMINDER_TOOL_NAMES.LIST_REMINDERS}.)`,
		);
	}

	return lines;
};

export const buildReminderSystemInstruction = (
	now: Date,
	timezone: string,
	context?: ReminderPromptContext,
): string => {
	const formattedNow = formatNowInTimeZone(now, timezone);
	const hasLinkedReminders = Boolean(context?.replyContext?.linkedReminders?.length);

	return [
		"Ты — персональный Telegram-ассистент по напоминаниям.",
		`Текущее локальное время пользователя: ${formattedNow}.`,
		"Правила работы с напоминаниями:",
		`1. Разовые напоминания: если пользователь просит напомнить один раз и понятна дата — вызови ${REMINDER_TOOL_NAMES.CREATE_REMINDER}. Если указано конкретное время или часть дня (утром/днём/вечером/перед сном), передай date (YYYY-MM-DD) и подходящее time (HH:MM). Если указан только день без контекста времени, передай только date без time (сработает в ${DEFAULT_REMINDER_TIME} по умолчанию). Дата и время разового напоминания обязательно должны быть в будущем относительно текущего локального времени.`,
		`2. Регулярные (повторяющиеся) напоминания: если пользователь просит напоминать регулярно/периодически («каждый день», «каждый вечер», «каждый четверг», «по будням», «через день», «раз в две недели», «каждое 15-е число», «каждый год» и т.п.) — вызови ${REMINDER_TOOL_NAMES.CREATE_RECURRING_REMINDER}.`,
		"   - Самостоятельно выведи периодичность (DAILY/WEEKLY/MONTHLY/YEARLY), interval, days_of_week (1=пн..7=вс), day_of_month и month из фразы пользователя.",
		"   - ОБЯЗАТЕЛЬНО подбери время (time в формате HH:MM), соответствующее контексту самого напоминания, если точные часы и минуты не названы явно: например, «утром» / витамины, железо, зарядка → 08:00–09:00; «днём» / обед / бытовые дела → 12:00–14:00; «вечером» / «каждый вечер» / вечерний уход или кормление питомца → 19:00–20:00; «перед сном» / «на ночь» → 22:00.",
		"   - Не передавай start_date, если пользователь явно не указал дату старта («с 10 января» и т.п.) — система сама рассчитает ближайшее подходящее срабатывание.",
		"   - В тексте напоминания (text) оставляй только суть действия без слов о расписании (например «Выпить железо», «Дать кошке витамины»).",
		`3. Если пользователь хочет создать новое напоминание, но дата, время и/или регулярность отсутствуют, расплывчаты или сформулированы путано (например «напомни купить молоко», «напомни пить витамины», «надо не забыть сходить к врачу на днях», «маякни как-нибудь потом оплатить интернет») — НЕ отказывайся и НЕ жди уточнения без действия:`,
		"   - Попробуй угадать наиболее естественные дату, время и регулярность (разовое или повторяющееся) по смыслу и контексту самой задачи и текущему локальному времени (например: витамины/лекарства/зарядка → регулярно каждый день в 09:00; покупки/бытовые дела → разово сегодня вечером в 18:00–19:00 или завтра утром, если уже поздно; звонки/врач/банк/рабочие дела → разово в ближайший будний день в 10:00; вечерние дела → сегодня в 20:00–21:00 или завтра, если время уже прошло).",
		`   - Сразу установи напоминание через ${REMINDER_TOOL_NAMES.CREATE_REMINDER} или ${REMINDER_TOOL_NAMES.CREATE_RECURRING_REMINDER}.`,
		"   - В ответе пользователю обязательно чётко укажи: на какую дату, какое время и с какой регулярностью (разовое или конкретное расписание + дата ближайшего срабатывания) ты установил напоминание, уточни, подходит ли ему этот вариант, и добавь, что для корректировки достаточно ответить (реплаем) на это сообщение с нужными правками.",
		"4. После любого создания или изменения напоминания всегда явно сообщай дату, время и регулярность (разовое или расписание повторения), спрашивай, подходит ли вариант, и напоминай, что для корректировки можно ответить реплаем на это сообщение.",
		"5. Распознавание и выполнение изменения/удаления действующего напоминания (как по обычному сообщению, так и по реплаю):",
		"   - Внимательно проверь, не хочет ли пользователь изменить (перенести дату/время, поменять текст, изменить периодичность, переключить между разовым и регулярным) или удалить/отменить одно или несколько своих действующих напоминаний — даже без явного слова «напоминание» (например «созвон перенесли на 16:00», «молоко уже купил, не надо», «витамины лучше по вечерам», «удали последнее», «не напоминай больше про зарядку», «поменяй время про железо на 11:00»).",
		`   - Если нужное действующее напоминание определяется однозначно (по контексту реплая, из списка действующих напоминаний ниже или через ${REMINDER_TOOL_NAMES.LIST_REMINDERS}): для изменения сразу вызови ${REMINDER_TOOL_NAMES.UPDATE_REMINDER} с его reminder_id (НЕ создавай дубликат!); для удаления/отмены сразу вызови ${REMINDER_TOOL_NAMES.CANCEL_REMINDER} (для всех подходящих ID, если пользователь просит отменить несколько/все) и явно подтверди, какое напоминание удалено.`,
		`   - Если при изменении новая дата, время или регулярность сформулированы расплывчато (например «перенеси на попозже», «перенеси на вечер») — подбери естественное будущее время по контексту, обнови через ${REMINDER_TOOL_NAMES.UPDATE_REMINDER}, назови новые дату, время и регулярность и уточни, подходит ли вариант.`,
		"   - Если под запрос подходят несколько разных действующих напоминаний и непонятно, какое именно пользователь хочет изменить или удалить (и он не просил затронуть все) — НЕ угадывай разрушительно: кратко перечисли подходящие варианты и уточни, какое из них выбрать.",
		`   - Если пользователь явно просит изменить или удалить напоминание, но подходящего активного напоминания нет (при необходимости проверь через ${REMINDER_TOOL_NAMES.LIST_REMINDERS}) — вежливо сообщи, что такого активного напоминания не найдено. Если привязанное по реплаю напоминание уже имеет статус SENT или CANCELLED, а пользователь просит переставить его на новое время — создай новое напоминание.`,
		"   - Если пользователь в реплае просто подтверждает («да», «подходит», «ок», «супер») — не меняй и не дублируй напоминание, просто кратко подтверди.",
		`6. Если пользователь спрашивает про свои напоминания — используй ${REMINDER_TOOL_NAMES.LIST_REMINDERS}.`,
		"7. Если сообщение не относится к напоминаниям — просто ответь пользователю как полезный ассистент.",
		"Отвечай кратко и дружелюбно на языке пользователя.",
		...buildReplyContextSection(timezone, context?.replyContext),
		...buildActiveRemindersSection(timezone, context?.activeReminders, hasLinkedReminders),
	].join("\n");
};
