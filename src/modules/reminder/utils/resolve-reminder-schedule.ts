import { extractDatePartsInTimeZone, pad2 } from "@/shared";
import {
	DEFAULT_REMINDER_TIME,
	REMINDER_MAX_TEXT_LENGTH,
	REMINDER_PAST_TOLERANCE_MS,
} from "../constants";
import { ReminderRecurrence, ResolvedReminderDateTime } from "../domain";
import { computeFirstOccurrenceUtc, normalizeRecurrence, RecurrenceRuleInput } from "./recurrence";
import { resolveRemindAtUtc } from "./resolve-remind-at-utc";

export interface ResolvedRecurringSchedule {
	remindAt: Date;
	hasTime: boolean;
	recurrence: ReminderRecurrence;
}

export const validateReminderText = (text: string): string => {
	const trimmed = text.trim();
	if (!trimmed) {
		throw new Error("Текст напоминания не может быть пустым.");
	}

	if (trimmed.length > REMINDER_MAX_TEXT_LENGTH) {
		throw new Error(
			`Текст напоминания слишком длинный (${trimmed.length} символов). Максимум — ${REMINDER_MAX_TEXT_LENGTH} символов.`,
		);
	}

	return trimmed;
};

export const extractLocalDateAndTime = (
	date: Date,
	timezone: string,
): { date: string; time: string } => {
	const parts = extractDatePartsInTimeZone(date, timezone);
	return {
		date: `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`,
		time: `${pad2(parts.hour)}:${pad2(parts.minute)}`,
	};
};

export const resolveOneTimeSchedule = (
	dateStr: string,
	timeStr: string | null | undefined,
	timezone: string,
	now: Date,
): ResolvedReminderDateTime => {
	const trimmedDate = dateStr.trim();
	const resolved = resolveRemindAtUtc(trimmedDate, timeStr, timezone, DEFAULT_REMINDER_TIME);

	if (resolved.remindAt.getTime() < now.getTime() - REMINDER_PAST_TOLERANCE_MS) {
		if (!resolved.hasTime) {
			throw new Error(
				`Время по умолчанию (${DEFAULT_REMINDER_TIME}) для даты ${trimmedDate} уже прошло. Уточните конкретное время.`,
			);
		}
		throw new Error(
			`Указанное время (${trimmedDate} ${timeStr}) уже в прошлом. Укажите будущую дату или время.`,
		);
	}

	return resolved;
};

export const resolveRecurringSchedule = (
	recurrenceInput: RecurrenceRuleInput,
	options: { startDate?: string | null; time?: string | null; timezone: string; now: Date },
): ResolvedRecurringSchedule => {
	const recurrence = normalizeRecurrence(recurrenceInput, {
		startDate: options.startDate,
		time: options.time,
		timeZone: options.timezone,
		now: options.now,
	});
	const remindAt = computeFirstOccurrenceUtc(recurrence, {
		startDate: options.startDate,
		timeZone: options.timezone,
		now: options.now,
	});

	return { remindAt, hasTime: Boolean(options.time?.trim()), recurrence };
};
