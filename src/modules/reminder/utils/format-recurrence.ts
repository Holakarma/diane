import { RecurrenceFrequency, ReminderRecurrence } from "../domain";

const WEEKDAY_EVERY_ACCUSATIVE: Record<number, string> = {
	1: "каждый понедельник",
	2: "каждый вторник",
	3: "каждую среду",
	4: "каждый четверг",
	5: "каждую пятницу",
	6: "каждую субботу",
	7: "каждое воскресенье",
};

const WEEKDAY_SHORT: Record<number, string> = {
	1: "пн",
	2: "вт",
	3: "ср",
	4: "чт",
	5: "пт",
	6: "сб",
	7: "вс",
};

const MONTH_GENITIVE: Record<number, string> = {
	1: "января",
	2: "февраля",
	3: "марта",
	4: "апреля",
	5: "мая",
	6: "июня",
	7: "июля",
	8: "августа",
	9: "сентября",
	10: "октября",
	11: "ноября",
	12: "декабря",
};

const pluralizeRu = (value: number, one: string, few: string, many: string): string => {
	const mod100 = value % 100;
	if (mod100 >= 11 && mod100 <= 14) {
		return many;
	}
	const mod10 = value % 10;
	if (mod10 === 1) {
		return one;
	}
	if (mod10 >= 2 && mod10 <= 4) {
		return few;
	}
	return many;
};

const formatDaily = (recurrence: ReminderRecurrence): string => {
	if (recurrence.interval === 1) {
		return `каждый день в ${recurrence.time}`;
	}
	if (recurrence.interval === 2) {
		return `через день в ${recurrence.time}`;
	}
	const unit = pluralizeRu(recurrence.interval, "день", "дня", "дней");
	return `каждые ${recurrence.interval} ${unit} в ${recurrence.time}`;
};

const formatWeeklySingleInterval = (days: number[], time: string): string => {
	const key = days.join(",");
	if (key === "1,2,3,4,5") {
		return `по будням в ${time}`;
	}
	if (key === "6,7") {
		return `по выходным в ${time}`;
	}
	if (key === "1,2,3,4,5,6,7") {
		return `каждый день в ${time}`;
	}
	if (days.length === 1) {
		const phrase = WEEKDAY_EVERY_ACCUSATIVE[days[0]] ?? "каждую неделю";
		return `${phrase} в ${time}`;
	}
	const shortNames = days.map((d) => WEEKDAY_SHORT[d] ?? String(d)).join(", ");
	return `по ${shortNames} в ${time}`;
};

const formatWeekly = (recurrence: ReminderRecurrence): string => {
	const days = [...recurrence.daysOfWeek].sort((a, b) => a - b);
	if (recurrence.interval === 1) {
		return formatWeeklySingleInterval(days, recurrence.time);
	}
	const unit = pluralizeRu(recurrence.interval, "неделю", "недели", "недель");
	const shortNames = days.map((d) => WEEKDAY_SHORT[d] ?? String(d)).join(", ");
	const daysSuffix = shortNames ? ` (${shortNames})` : "";
	return `каждые ${recurrence.interval} ${unit}${daysSuffix} в ${recurrence.time}`;
};

const formatMonthly = (recurrence: ReminderRecurrence): string => {
	const day = recurrence.dayOfMonth ?? 1;
	if (recurrence.interval === 1) {
		return `каждое ${day}-е число в ${recurrence.time}`;
	}
	const unit = pluralizeRu(recurrence.interval, "месяц", "месяца", "месяцев");
	return `каждые ${recurrence.interval} ${unit}, ${day}-го числа в ${recurrence.time}`;
};

const formatYearly = (recurrence: ReminderRecurrence): string => {
	const day = recurrence.dayOfMonth ?? 1;
	const monthName = MONTH_GENITIVE[recurrence.month ?? 1] ?? String(recurrence.month ?? 1);
	if (recurrence.interval === 1) {
		return `каждый год ${day} ${monthName} в ${recurrence.time}`;
	}
	const unit = pluralizeRu(recurrence.interval, "год", "года", "лет");
	return `каждые ${recurrence.interval} ${unit} ${day} ${monthName} в ${recurrence.time}`;
};

const SCHEDULE_FORMATTERS: Record<RecurrenceFrequency, (r: ReminderRecurrence) => string> = {
	DAILY: formatDaily,
	WEEKLY: formatWeekly,
	MONTHLY: formatMonthly,
	YEARLY: formatYearly,
};

export const formatRecurrenceSchedule = (recurrence: ReminderRecurrence): string =>
	SCHEDULE_FORMATTERS[recurrence.frequency](recurrence);
