import { Reminder } from "../../../generated/prisma/client";
import { normalizeTimeZone } from "../utils";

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

export const formatReminderList = (reminders: Reminder[], timeZone: string): string => {
	const tz = normalizeTimeZone(timeZone);
	const lines = reminders.map((item, index) => {
		const when = formatReminderDateTime(item.remindAt, tz, item.hasTime);
		return `${index + 1}. ${when} — ${item.text}`;
	});

	return `⏰ Активные напоминания (${tz}):\n\n${lines.join("\n")}\n\nЧтобы отменить, просто напишите в чат, какое напоминание убрать.`;
};
