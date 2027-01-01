import {
	formatRecurrenceSchedule,
	formatReminderDateTime,
	REMINDER_DELAY_NOTICE_THRESHOLD_MS,
	ReminderDueEvent,
} from "@/modules/reminder";
import { TELEGRAM_MAX_MESSAGE_LENGTH } from "../constants";

const REMINDER_HEADER = "⏰ Напоминание:\n\n";

export const formatDueReminderMessage = (
	event: Pick<ReminderDueEvent, "text" | "remindAt" | "hasTime" | "timezone"> &
		Partial<Pick<ReminderDueEvent, "recurrence">>,
	now: Date = new Date(),
): string => {
	const recurrenceSuffix = event.recurrence
		? `\n\n🔁 Повторяется: ${formatRecurrenceSchedule(event.recurrence)}`
		: "";
	const delayMs = now.getTime() - event.remindAt.getTime();
	const delaySuffix =
		delayMs >= REMINDER_DELAY_NOTICE_THRESHOLD_MS
			? `\n\n⏱ Планировалось на ${formatReminderDateTime(event.remindAt, event.timezone, event.hasTime)} (отправлено с задержкой)`
			: "";
	const footer = `${recurrenceSuffix}${delaySuffix}`;

	const availableBodyLength = Math.max(
		1,
		TELEGRAM_MAX_MESSAGE_LENGTH - REMINDER_HEADER.length - footer.length,
	);
	const safeBody =
		event.text.length > availableBodyLength
			? `${event.text.slice(0, availableBodyLength - 1)}…`
			: event.text;

	return `${REMINDER_HEADER}${safeBody}${footer}`;
};
