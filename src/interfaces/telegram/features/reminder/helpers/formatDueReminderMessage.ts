import {
	formatReminderDateTime,
	REMINDER_DELAY_NOTICE_THRESHOLD_MS,
	ReminderDueEvent,
} from "@/modules/reminder";
import { TELEGRAM_MAX_MESSAGE_LENGTH } from "../constants";

const REMINDER_HEADER = "⏰ Напоминание:\n\n";

export const formatDueReminderMessage = (
	event: Pick<ReminderDueEvent, "text" | "remindAt" | "hasTime" | "timezone">,
	now: Date = new Date(),
): string => {
	const delayMs = now.getTime() - event.remindAt.getTime();
	const delaySuffix =
		delayMs >= REMINDER_DELAY_NOTICE_THRESHOLD_MS
			? `\n\n⏱ Планировалось на ${formatReminderDateTime(event.remindAt, event.timezone, event.hasTime)} (отправлено с задержкой)`
			: "";

	const availableBodyLength = Math.max(
		1,
		TELEGRAM_MAX_MESSAGE_LENGTH - REMINDER_HEADER.length - delaySuffix.length,
	);
	const safeBody =
		event.text.length > availableBodyLength
			? `${event.text.slice(0, availableBodyLength - 1)}…`
			: event.text;

	return `${REMINDER_HEADER}${safeBody}${delaySuffix}`;
};
