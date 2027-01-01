import { normalizeTimeZone } from "@/shared";
import { ReminderEntity } from "../domain";

export const formatReminderDateTime = (date: Date, timeZone: string, hasTime: boolean): string => {
	const tz = normalizeTimeZone(timeZone);
	const dateFormatted = new Intl.DateTimeFormat("ru-RU", {
		timeZone: tz,
		day: "2-digit",
		month: "2-digit",
		year: "numeric",
	}).format(date);

	const timeFormatted = new Intl.DateTimeFormat("ru-RU", {
		timeZone: tz,
		hour: "2-digit",
		minute: "2-digit",
		hourCycle: "h23",
	}).format(date);

	if (!hasTime) {
		return `${dateFormatted} (в ${timeFormatted} по умолчанию)`;
	}

	return `${dateFormatted} в ${timeFormatted}`;
};

export const formatReminderList = (reminders: ReminderEntity[], timeZone: string): string => {
	const tz = normalizeTimeZone(timeZone);
	const lines = reminders.map((item, index) => {
		const when = formatReminderDateTime(item.remindAt, tz, item.hasTime);
		const retrySuffix = item.attempts > 0 ? ` [повтор #${item.attempts}]` : "";
		return `${index + 1}. ${when} — ${item.text}${retrySuffix}`;
	});

	return `⏰ Активные напоминания (${tz}):\n\n${lines.join("\n")}\n\nЧтобы отменить, просто напишите в чат, какое напоминание убрать.`;
};

export const formatFailedReminderList = (reminders: ReminderEntity[], timeZone: string): string => {
	const tz = normalizeTimeZone(timeZone);
	const lines = reminders.map((item, index) => {
		const when = formatReminderDateTime(item.remindAt, tz, item.hasTime);
		const reason = item.error ? ` (${item.error.slice(0, 80)})` : "";
		return `${index + 1}. ${when} — ${item.text}${reason}`;
	});

	return `⚠️ Не удалось отправить (${reminders.length}):\n\n${lines.join("\n")}\n\nЧтобы попробовать отправить их снова, выполните: /reminders retry`;
};
