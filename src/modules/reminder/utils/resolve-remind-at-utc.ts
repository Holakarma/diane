import { parseIsoDate, parseTime24, zonedDateTimeToUtc } from "@/shared";
import { DEFAULT_REMINDER_TIME } from "../constants";
import { ResolvedReminderDateTime } from "../domain";

export const resolveRemindAtUtc = (
	dateStr: string,
	timeStr: string | null | undefined,
	timeZone: string,
	defaultTime: string = DEFAULT_REMINDER_TIME,
): ResolvedReminderDateTime => {
	const parsedDate = parseIsoDate(dateStr);
	const trimmedTime = timeStr?.trim();
	const hasTime = Boolean(trimmedTime);
	const effectiveTime = hasTime && trimmedTime ? trimmedTime : defaultTime;
	const parsedTime = parseTime24(effectiveTime);

	const remindAt = zonedDateTimeToUtc(
		{
			year: parsedDate.year,
			month: parsedDate.month,
			day: parsedDate.day,
			hour: parsedTime.hour,
			minute: parsedTime.minute,
		},
		timeZone,
	);

	return { remindAt, hasTime, effectiveTime };
};
