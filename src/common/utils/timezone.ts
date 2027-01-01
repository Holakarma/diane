import { DEFAULT_TIMEZONE } from "../constants";
import { pad2 } from "./dateTime";

export interface ZonedDateParts {
	year: number;
	month: number;
	day: number;
	hour: number;
	minute: number;
	second: number;
}

export const isValidTimeZone = (timeZone: string): boolean => {
	try {
		new Intl.DateTimeFormat("en-US", { timeZone });
		return true;
	} catch {
		return false;
	}
};

export const normalizeTimeZone = (timeZone?: string | null): string => {
	if (timeZone && isValidTimeZone(timeZone)) {
		return timeZone;
	}
	return DEFAULT_TIMEZONE;
};

export const extractDatePartsInTimeZone = (date: Date, timeZone: string): ZonedDateParts => {
	const formatter = new Intl.DateTimeFormat("en-US", {
		timeZone,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
		hourCycle: "h23",
	});

	const partsMap = new Map<string, number>();
	for (const part of formatter.formatToParts(date)) {
		if (part.type !== "literal") {
			partsMap.set(part.type, Number(part.value));
		}
	}

	const rawHour = partsMap.get("hour") ?? 0;

	return {
		year: partsMap.get("year") ?? 0,
		month: partsMap.get("month") ?? 1,
		day: partsMap.get("day") ?? 1,
		hour: rawHour === 24 ? 0 : rawHour,
		minute: partsMap.get("minute") ?? 0,
		second: partsMap.get("second") ?? 0,
	};
};

export const getTimeZoneOffsetMs = (utcMs: number, timeZone: string): number => {
	const parts = extractDatePartsInTimeZone(new Date(utcMs), timeZone);
	const asUtc = Date.UTC(
		parts.year,
		parts.month - 1,
		parts.day,
		parts.hour,
		parts.minute,
		parts.second,
	);
	const truncatedUtc = Math.floor(utcMs / 1000) * 1000;
	return asUtc - truncatedUtc;
};

export const zonedDateTimeToUtc = (
	parts: { year: number; month: number; day: number; hour: number; minute: number },
	timeZone: string,
): Date => {
	const tz = normalizeTimeZone(timeZone);
	const utcGuess = Date.UTC(
		parts.year,
		parts.month - 1,
		parts.day,
		parts.hour,
		parts.minute,
		0,
		0,
	);
	const firstPass = utcGuess - getTimeZoneOffsetMs(utcGuess, tz);
	const finalUtc = utcGuess - getTimeZoneOffsetMs(firstPass, tz);
	return new Date(finalUtc);
};

export const formatNowInTimeZone = (date: Date, timeZone: string): string => {
	const tz = normalizeTimeZone(timeZone);
	const parts = extractDatePartsInTimeZone(date, tz);
	const weekday = new Intl.DateTimeFormat("ru-RU", { timeZone: tz, weekday: "long" }).format(
		date,
	);

	return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)} ${pad2(parts.hour)}:${pad2(parts.minute)} (${weekday}), часовой пояс: ${tz}`;
};
