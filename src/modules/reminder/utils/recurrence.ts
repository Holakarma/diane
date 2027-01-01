import {
	extractDatePartsInTimeZone,
	normalizeTimeZone,
	ParsedDate,
	pad2,
	parseIsoDate,
	parseTime24,
	zonedDateTimeToUtc,
} from "@/shared";
import { DEFAULT_REMINDER_TIME, REMINDER_MAX_RECURRENCE_INTERVAL } from "../constants";
import { RecurrenceFrequency, ReminderRecurrence } from "../domain";

export interface RecurrenceRuleInput {
	frequency: string;
	interval?: number | null;
	daysOfWeek?: number[] | null;
	dayOfMonth?: number | null;
	month?: number | null;
}

export interface NormalizeRecurrenceOptions {
	startDate?: string | null;
	time?: string | null;
	timeZone: string;
	now: Date;
}

export interface ComputeFirstOccurrenceOptions {
	startDate?: string | null;
	timeZone: string;
	now: Date;
}

interface OccurrenceSearchContext {
	anchorDate: ParsedDate;
	cutoffDate: ParsedDate;
	toUtc: (date: ParsedDate) => Date;
	matches: (utcDate: Date) => boolean;
}

type OccurrenceFinder = (recurrence: ReminderRecurrence, ctx: OccurrenceSearchContext) => Date;

const MS_PER_DAY = 86_400_000;
const LEAP_REFERENCE_YEAR = 2024;
const VALID_FREQUENCIES = new Set<string>(["DAILY", "WEEKLY", "MONTHLY", "YEARLY"]);

const getDaysInMonth = (year: number, month: number): number =>
	new Date(Date.UTC(year, month, 0)).getUTCDate();

const getIsoWeekday = (date: ParsedDate): number => {
	const jsDay = new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay();
	return jsDay === 0 ? 7 : jsDay;
};

const addCivilDays = (date: ParsedDate, days: number): ParsedDate => {
	const shifted = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
	return {
		year: shifted.getUTCFullYear(),
		month: shifted.getUTCMonth() + 1,
		day: shifted.getUTCDate(),
	};
};

const diffCivilDays = (a: ParsedDate, b: ParsedDate): number =>
	Math.round(
		(Date.UTC(a.year, a.month - 1, a.day) - Date.UTC(b.year, b.month - 1, b.day)) / MS_PER_DAY,
	);

const addCivilMonths = (
	year: number,
	month: number,
	dayOfMonth: number,
	deltaMonths: number,
): ParsedDate => {
	const totalMonths = year * 12 + (month - 1) + deltaMonths;
	const targetYear = Math.floor(totalMonths / 12);
	const targetMonth = (totalMonths % 12) + 1;
	const clampedDay = Math.min(dayOfMonth, getDaysInMonth(targetYear, targetMonth));
	return { year: targetYear, month: targetMonth, day: clampedDay };
};

const parseFrequency = (raw: string): RecurrenceFrequency => {
	const normalized = raw.trim().toUpperCase();
	if (!VALID_FREQUENCIES.has(normalized)) {
		throw new Error(
			`Неподдерживаемая периодичность "${raw}". Допустимы: DAILY, WEEKLY, MONTHLY, YEARLY.`,
		);
	}
	return normalized as RecurrenceFrequency;
};

const parseInterval = (raw?: number | null): number => {
	if (raw === undefined || raw === null) {
		return 1;
	}
	if (!Number.isInteger(raw) || raw < 1 || raw > REMINDER_MAX_RECURRENCE_INTERVAL) {
		throw new Error(
			`Интервал повторения должен быть целым числом от 1 до ${REMINDER_MAX_RECURRENCE_INTERVAL}.`,
		);
	}
	return raw;
};

const parseDaysOfWeek = (raw: number[] | null | undefined, fallbackDay: number): number[] => {
	if (!raw || raw.length === 0) {
		return [fallbackDay];
	}

	const unique = new Set<number>();
	for (const day of raw) {
		if (!Number.isInteger(day) || day < 1 || day > 7) {
			throw new Error("Дни недели должны быть целыми числами от 1 (пн) до 7 (вс).");
		}
		unique.add(day);
	}

	return [...unique].sort((a, b) => a - b);
};

const parseIntegerInRange = (
	raw: number | null | undefined,
	fallback: number,
	min: number,
	max: number,
	label: string,
): number => {
	const value = raw ?? fallback;
	if (!Number.isInteger(value) || value < min || value > max) {
		throw new Error(`${label} должно быть целым числом от ${min} до ${max}.`);
	}
	return value;
};

export const normalizeRecurrence = (
	input: RecurrenceRuleInput,
	options: NormalizeRecurrenceOptions,
): ReminderRecurrence => {
	const frequency = parseFrequency(input.frequency);
	const interval = parseInterval(input.interval);
	const tz = normalizeTimeZone(options.timeZone);
	const rawTime = options.time?.trim() || DEFAULT_REMINDER_TIME;
	const parsedTime = parseTime24(rawTime);
	const time = `${pad2(parsedTime.hour)}:${pad2(parsedTime.minute)}`;

	const trimmedStart = options.startDate?.trim();
	const referenceDate: ParsedDate = trimmedStart
		? parseIsoDate(trimmedStart)
		: extractDatePartsInTimeZone(options.now, tz);

	if (frequency === "DAILY") {
		return { frequency, interval, daysOfWeek: [], dayOfMonth: null, month: null, time };
	}

	if (frequency === "WEEKLY") {
		const daysOfWeek = parseDaysOfWeek(input.daysOfWeek, getIsoWeekday(referenceDate));
		return { frequency, interval, daysOfWeek, dayOfMonth: null, month: null, time };
	}

	if (frequency === "MONTHLY") {
		const dayOfMonth = parseIntegerInRange(
			input.dayOfMonth,
			referenceDate.day,
			1,
			31,
			"Число месяца",
		);
		return { frequency, interval, daysOfWeek: [], dayOfMonth, month: null, time };
	}

	const month = parseIntegerInRange(input.month, referenceDate.month, 1, 12, "Номер месяца");
	const dayOfMonth = parseIntegerInRange(
		input.dayOfMonth,
		referenceDate.day,
		1,
		31,
		"Число месяца",
	);
	const maxDays = getDaysInMonth(LEAP_REFERENCE_YEAR, month);
	if (dayOfMonth > maxDays) {
		throw new Error(`Несуществующая календарная дата: ${dayOfMonth}.${pad2(month)}.`);
	}

	return { frequency, interval, daysOfWeek: [], dayOfMonth, month, time };
};

const findDailyOccurrence: OccurrenceFinder = (recurrence, ctx) => {
	const daysDiff = Math.max(0, diffCivilDays(ctx.cutoffDate, ctx.anchorDate));
	const startStep = Math.floor(daysDiff / recurrence.interval);

	for (let step = startStep; step <= startStep + 3; step++) {
		const candidate = addCivilDays(ctx.anchorDate, step * recurrence.interval);
		const utc = ctx.toUtc(candidate);
		if (ctx.matches(utc)) {
			return utc;
		}
	}

	throw new Error("Не удалось вычислить следующее ежедневное напоминание.");
};

const findWeeklyOccurrence: OccurrenceFinder = (recurrence, ctx) => {
	const days =
		recurrence.daysOfWeek.length > 0 ? recurrence.daysOfWeek : [getIsoWeekday(ctx.anchorDate)];
	const anchorWeekStart = addCivilDays(ctx.anchorDate, -(getIsoWeekday(ctx.anchorDate) - 1));
	const cutoffWeekStart = addCivilDays(ctx.cutoffDate, -(getIsoWeekday(ctx.cutoffDate) - 1));
	const weeksDiff = Math.max(0, Math.floor(diffCivilDays(cutoffWeekStart, anchorWeekStart) / 7));
	const startStep = Math.floor(weeksDiff / recurrence.interval);

	for (let step = startStep; step <= startStep + 3; step++) {
		const weekStart = addCivilDays(anchorWeekStart, step * recurrence.interval * 7);
		for (const weekday of days) {
			const candidate = addCivilDays(weekStart, weekday - 1);
			if (diffCivilDays(candidate, ctx.anchorDate) < 0) {
				continue;
			}
			const utc = ctx.toUtc(candidate);
			if (ctx.matches(utc)) {
				return utc;
			}
		}
	}

	throw new Error("Не удалось вычислить следующее еженедельное напоминание.");
};

const findMonthlyOccurrence: OccurrenceFinder = (recurrence, ctx) => {
	const dayOfMonth = recurrence.dayOfMonth ?? ctx.anchorDate.day;
	const monthsDiff = Math.max(
		0,
		(ctx.cutoffDate.year - ctx.anchorDate.year) * 12 +
			(ctx.cutoffDate.month - ctx.anchorDate.month),
	);
	const startStep = Math.floor(monthsDiff / recurrence.interval);

	for (let step = startStep; step <= startStep + 3; step++) {
		const candidate = addCivilMonths(
			ctx.anchorDate.year,
			ctx.anchorDate.month,
			dayOfMonth,
			step * recurrence.interval,
		);
		if (diffCivilDays(candidate, ctx.anchorDate) < 0) {
			continue;
		}
		const utc = ctx.toUtc(candidate);
		if (ctx.matches(utc)) {
			return utc;
		}
	}

	throw new Error("Не удалось вычислить следующее ежемесячное напоминание.");
};

const findYearlyOccurrence: OccurrenceFinder = (recurrence, ctx) => {
	const month = recurrence.month ?? ctx.anchorDate.month;
	const dayOfMonth = recurrence.dayOfMonth ?? ctx.anchorDate.day;
	const yearsDiff = Math.max(0, ctx.cutoffDate.year - ctx.anchorDate.year);
	const startStep = Math.floor(yearsDiff / recurrence.interval);

	for (let step = startStep; step <= startStep + 3; step++) {
		const year = ctx.anchorDate.year + step * recurrence.interval;
		const candidate: ParsedDate = {
			year,
			month,
			day: Math.min(dayOfMonth, getDaysInMonth(year, month)),
		};
		if (diffCivilDays(candidate, ctx.anchorDate) < 0) {
			continue;
		}
		const utc = ctx.toUtc(candidate);
		if (ctx.matches(utc)) {
			return utc;
		}
	}

	throw new Error("Не удалось вычислить следующее ежегодное напоминание.");
};

const OCCURRENCE_FINDERS: Record<RecurrenceFrequency, OccurrenceFinder> = {
	DAILY: findDailyOccurrence,
	WEEKLY: findWeeklyOccurrence,
	MONTHLY: findMonthlyOccurrence,
	YEARLY: findYearlyOccurrence,
};

const findOccurrenceUtc = (
	recurrence: ReminderRecurrence,
	anchorDate: ParsedDate,
	cutoffMs: number,
	inclusive: boolean,
	timeZone: string,
): Date => {
	const tz = normalizeTimeZone(timeZone);
	const parsedTime = parseTime24(recurrence.time);
	const cutoffParts = extractDatePartsInTimeZone(new Date(cutoffMs), tz);

	return OCCURRENCE_FINDERS[recurrence.frequency](recurrence, {
		anchorDate,
		cutoffDate: { year: cutoffParts.year, month: cutoffParts.month, day: cutoffParts.day },
		toUtc: (date) =>
			zonedDateTimeToUtc(
				{
					year: date.year,
					month: date.month,
					day: date.day,
					hour: parsedTime.hour,
					minute: parsedTime.minute,
				},
				tz,
			),
		matches: (utcDate) =>
			inclusive ? utcDate.getTime() >= cutoffMs : utcDate.getTime() > cutoffMs,
	});
};

export const computeFirstOccurrenceUtc = (
	recurrence: ReminderRecurrence,
	options: ComputeFirstOccurrenceOptions,
): Date => {
	const tz = normalizeTimeZone(options.timeZone);
	const trimmedStart = options.startDate?.trim();
	const nowParts = extractDatePartsInTimeZone(options.now, tz);
	const anchorDate: ParsedDate = trimmedStart
		? parseIsoDate(trimmedStart)
		: { year: nowParts.year, month: nowParts.month, day: nowParts.day };

	return findOccurrenceUtc(recurrence, anchorDate, options.now.getTime(), true, tz);
};

export const computeNextOccurrenceUtc = (
	recurrence: ReminderRecurrence,
	previousRemindAt: Date,
	now: Date,
	timeZone: string,
): Date => {
	const tz = normalizeTimeZone(timeZone);
	const prevParts = extractDatePartsInTimeZone(previousRemindAt, tz);
	const anchorDate: ParsedDate = {
		year: prevParts.year,
		month: prevParts.month,
		day: prevParts.day,
	};
	const cutoffMs = Math.max(previousRemindAt.getTime(), now.getTime());

	return findOccurrenceUtc(recurrence, anchorDate, cutoffMs, false, tz);
};
