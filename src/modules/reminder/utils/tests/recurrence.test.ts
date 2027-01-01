import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ReminderRecurrence } from "../../domain";
import { formatRecurrenceSchedule } from "../format-recurrence";
import {
	computeFirstOccurrenceUtc,
	computeNextOccurrenceUtc,
	normalizeRecurrence,
} from "../recurrence";

describe("recurrence utils", () => {
	describe("normalizeRecurrence", () => {
		const now = new Date("2027-01-01T18:30:00.000Z"); // 21:30 Europe/Moscow (Friday)

		it("deduplicates and sorts WEEKLY daysOfWeek and normalizes time", () => {
			const rule = normalizeRecurrence(
				{ frequency: "weekly", daysOfWeek: [5, 1, 4, 1], interval: 1 },
				{ time: "09:00", timeZone: "Europe/Moscow", now },
			);

			assert.deepEqual(rule, {
				frequency: "WEEKLY",
				interval: 1,
				daysOfWeek: [1, 4, 5],
				dayOfMonth: null,
				month: null,
				time: "09:00",
			});
		});

		it("rejects invalid frequencies, out-of-range intervals, weekdays, and impossible calendar dates", () => {
			assert.throws(
				() =>
					normalizeRecurrence(
						{ frequency: "HOURLY" },
						{ time: "09:00", timeZone: "UTC", now },
					),
				/Неподдерживаемая периодичность/,
			);
			assert.throws(
				() =>
					normalizeRecurrence(
						{ frequency: "DAILY", interval: 0 },
						{ time: "09:00", timeZone: "UTC", now },
					),
				/Интервал повторения/,
			);
			assert.throws(
				() =>
					normalizeRecurrence(
						{ frequency: "WEEKLY", daysOfWeek: [0, 8] },
						{ time: "09:00", timeZone: "UTC", now },
					),
				/Дни недели/,
			);
			assert.throws(
				() =>
					normalizeRecurrence(
						{ frequency: "YEARLY", month: 2, dayOfMonth: 30 },
						{ time: "09:00", timeZone: "UTC", now },
					),
				/Несуществующая календарная дата/,
			);
		});

		it("accepts Feb 29 for YEARLY recurrence", () => {
			const rule = normalizeRecurrence(
				{ frequency: "YEARLY", month: 2, dayOfMonth: 29 },
				{ time: "10:00", timeZone: "UTC", now },
			);
			assert.equal(rule.month, 2);
			assert.equal(rule.dayOfMonth, 29);
		});
	});

	describe("computeFirstOccurrenceUtc", () => {
		it("schedules weekly Thursday reminder on the upcoming Thursday from Friday", () => {
			// Friday 2027-01-01 21:30 Europe/Moscow (UTC+3 -> 18:30Z)
			const now = new Date("2027-01-01T18:30:00.000Z");
			const rule: ReminderRecurrence = {
				frequency: "WEEKLY",
				interval: 1,
				daysOfWeek: [4],
				dayOfMonth: null,
				month: null,
				time: "09:00",
			};

			const first = computeFirstOccurrenceUtc(rule, { timeZone: "Europe/Moscow", now });

			// Thursday 2027-01-07 09:00 MSK = 06:00Z
			assert.equal(first.toISOString(), "2027-01-07T06:00:00.000Z");
		});

		it("schedules daily evening reminder today if before 20:00 and tomorrow if already past 20:00", () => {
			const rule: ReminderRecurrence = {
				frequency: "DAILY",
				interval: 1,
				daysOfWeek: [],
				dayOfMonth: null,
				month: null,
				time: "20:00",
			};

			// 18:00 MSK -> same day 20:00 MSK (17:00Z)
			const beforeEvening = computeFirstOccurrenceUtc(rule, {
				timeZone: "Europe/Moscow",
				now: new Date("2027-01-01T15:00:00.000Z"),
			});
			assert.equal(beforeEvening.toISOString(), "2027-01-01T17:00:00.000Z");

			// 21:30 MSK -> next day 20:00 MSK (17:00Z)
			const afterEvening = computeFirstOccurrenceUtc(rule, {
				timeZone: "Europe/Moscow",
				now: new Date("2027-01-01T18:30:00.000Z"),
			});
			assert.equal(afterEvening.toISOString(), "2027-01-02T17:00:00.000Z");
		});

		it("respects explicit future startDate and snaps WEEKLY to first matching weekday on or after startDate", () => {
			const rule: ReminderRecurrence = {
				frequency: "WEEKLY",
				interval: 1,
				daysOfWeek: [4], // Thursday
				dayOfMonth: null,
				month: null,
				time: "09:00",
			};

			// 2027-01-15 is Friday -> first Thursday on or after is 2027-01-21
			const first = computeFirstOccurrenceUtc(rule, {
				startDate: "2027-01-15",
				timeZone: "UTC",
				now: new Date("2027-01-01T10:00:00.000Z"),
			});
			assert.equal(first.toISOString(), "2027-01-21T09:00:00.000Z");
		});
	});

	describe("computeNextOccurrenceUtc", () => {
		it("preserves biweekly multi-day cadence (Mon/Wed/Fri every 2 weeks)", () => {
			const rule: ReminderRecurrence = {
				frequency: "WEEKLY",
				interval: 2,
				daysOfWeek: [1, 3, 5],
				dayOfMonth: null,
				month: null,
				time: "09:00",
			};

			// Delivered Wed 2027-01-06 -> next is Fri 2027-01-08 (same active week)
			const afterWed = computeNextOccurrenceUtc(
				rule,
				new Date("2027-01-06T09:00:00.000Z"),
				new Date("2027-01-06T09:00:05.000Z"),
				"UTC",
			);
			assert.equal(afterWed.toISOString(), "2027-01-08T09:00:00.000Z");

			// Delivered Fri 2027-01-08 -> skips 1 week -> Mon 2027-01-18
			const afterFri = computeNextOccurrenceUtc(
				rule,
				new Date("2027-01-08T09:00:00.000Z"),
				new Date("2027-01-08T09:00:05.000Z"),
				"UTC",
			);
			assert.equal(afterFri.toISOString(), "2027-01-18T09:00:00.000Z");
		});

		it("clamps monthly 31st across shorter months without drifting from day 31", () => {
			const rule: ReminderRecurrence = {
				frequency: "MONTHLY",
				interval: 1,
				daysOfWeek: [],
				dayOfMonth: 31,
				month: null,
				time: "10:00",
			};

			// Jan 31 -> Feb 28 (2027 non-leap)
			const feb = computeNextOccurrenceUtc(
				rule,
				new Date("2027-01-31T10:00:00.000Z"),
				new Date("2027-01-31T10:00:05.000Z"),
				"UTC",
			);
			assert.equal(feb.toISOString(), "2027-02-28T10:00:00.000Z");

			// Feb 28 -> Mar 31 (restores day 31!)
			const mar = computeNextOccurrenceUtc(
				rule,
				feb,
				new Date("2027-02-28T10:00:05.000Z"),
				"UTC",
			);
			assert.equal(mar.toISOString(), "2027-03-31T10:00:00.000Z");

			// Mar 31 -> Apr 30
			const apr = computeNextOccurrenceUtc(
				rule,
				mar,
				new Date("2027-03-31T10:00:05.000Z"),
				"UTC",
			);
			assert.equal(apr.toISOString(), "2027-04-30T10:00:00.000Z");
		});

		it("handles leap-day YEARLY recurrence (Feb 29 -> Feb 28 in non-leap year)", () => {
			const rule: ReminderRecurrence = {
				frequency: "YEARLY",
				interval: 1,
				daysOfWeek: [],
				dayOfMonth: 29,
				month: 2,
				time: "09:00",
			};

			const next2029 = computeNextOccurrenceUtc(
				rule,
				new Date("2028-02-29T09:00:00.000Z"),
				new Date("2028-02-29T09:00:05.000Z"),
				"UTC",
			);
			assert.equal(next2029.toISOString(), "2029-02-28T09:00:00.000Z");
		});

		it("skips missed historical slots after multi-day server downtime", () => {
			const rule: ReminderRecurrence = {
				frequency: "DAILY",
				interval: 1,
				daysOfWeek: [],
				dayOfMonth: null,
				month: null,
				time: "20:00",
			};

			// Scheduled Jan 1 20:00 UTC, delivered after 3-day outage on Jan 4 10:00 UTC
			const next = computeNextOccurrenceUtc(
				rule,
				new Date("2027-01-01T20:00:00.000Z"),
				new Date("2027-01-04T10:00:00.000Z"),
				"UTC",
			);
			assert.equal(next.toISOString(), "2027-01-04T20:00:00.000Z");
		});

		it("preserves local wall-clock time across DST spring-forward transition", () => {
			const rule: ReminderRecurrence = {
				frequency: "DAILY",
				interval: 1,
				daysOfWeek: [],
				dayOfMonth: null,
				month: null,
				time: "20:00",
			};

			// 2027-03-13 20:00 America/New_York (EST, UTC-5) = 2027-03-14T01:00:00Z
			// DST starts 2027-03-14 02:00 -> 2027-03-14 20:00 EDT (UTC-4) = 2027-03-15T00:00:00Z
			const next = computeNextOccurrenceUtc(
				rule,
				new Date("2027-03-14T01:00:00.000Z"),
				new Date("2027-03-14T01:00:05.000Z"),
				"America/New_York",
			);
			assert.equal(next.toISOString(), "2027-03-15T00:00:00.000Z");
		});
	});

	describe("formatRecurrenceSchedule", () => {
		it("formats common Russian schedules naturally", () => {
			assert.equal(
				formatRecurrenceSchedule({
					frequency: "DAILY",
					interval: 1,
					daysOfWeek: [],
					dayOfMonth: null,
					month: null,
					time: "20:00",
				}),
				"каждый день в 20:00",
			);
			assert.equal(
				formatRecurrenceSchedule({
					frequency: "DAILY",
					interval: 2,
					daysOfWeek: [],
					dayOfMonth: null,
					month: null,
					time: "10:00",
				}),
				"через день в 10:00",
			);
			assert.equal(
				formatRecurrenceSchedule({
					frequency: "WEEKLY",
					interval: 1,
					daysOfWeek: [4],
					dayOfMonth: null,
					month: null,
					time: "09:00",
				}),
				"каждый четверг в 09:00",
			);
			assert.equal(
				formatRecurrenceSchedule({
					frequency: "WEEKLY",
					interval: 1,
					daysOfWeek: [1, 2, 3, 4, 5],
					dayOfMonth: null,
					month: null,
					time: "08:30",
				}),
				"по будням в 08:30",
			);
			assert.equal(
				formatRecurrenceSchedule({
					frequency: "MONTHLY",
					interval: 1,
					daysOfWeek: [],
					dayOfMonth: 15,
					month: null,
					time: "10:00",
				}),
				"каждое 15-е число в 10:00",
			);
			assert.equal(
				formatRecurrenceSchedule({
					frequency: "YEARLY",
					interval: 1,
					daysOfWeek: [],
					dayOfMonth: 15,
					month: 3,
					time: "09:00",
				}),
				"каждый год 15 марта в 09:00",
			);
		});
	});
});
