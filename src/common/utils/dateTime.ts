const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_PATTERN = /^(\d{2}):(\d{2})$/;

export interface ParsedDate {
	year: number;
	month: number;
	day: number;
}

export interface ParsedTime {
	hour: number;
	minute: number;
}

export const pad2 = (value: number): string => value.toString().padStart(2, "0");

export const parseIsoDate = (value: string): ParsedDate => {
	const match = DATE_PATTERN.exec(value.trim());
	if (!match) {
		throw new Error(`Некорректный формат даты "${value}". Ожидается YYYY-MM-DD.`);
	}

	const year = Number(match[1]);
	const month = Number(match[2]);
	const day = Number(match[3]);
	const check = new Date(Date.UTC(year, month - 1, day));

	if (
		check.getUTCFullYear() !== year ||
		check.getUTCMonth() !== month - 1 ||
		check.getUTCDate() !== day
	) {
		throw new Error(`Несуществующая дата "${value}".`);
	}

	return { year, month, day };
};

export const parseTime24 = (value: string): ParsedTime => {
	const match = TIME_PATTERN.exec(value.trim());
	if (!match) {
		throw new Error(`Некорректный формат времени "${value}". Ожидается HH:MM.`);
	}

	const hour = Number(match[1]);
	const minute = Number(match[2]);
	if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
		throw new Error(`Некорректное время "${value}".`);
	}

	return { hour, minute };
};
