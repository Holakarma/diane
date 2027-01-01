import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TELEGRAM_MAX_MESSAGE_LENGTH } from "../../constants";
import { formatDueReminderMessage } from "../format-due-reminder-message";

describe("formatDueReminderMessage", () => {
	it("omits delay notice when reminder is sent on time or under 5 minutes late", () => {
		const remindAt = new Date("2027-01-01T12:00:00.000Z");

		const onTime = formatDueReminderMessage(
			{ text: "Выпить воды", remindAt, hasTime: true, timezone: "Europe/Moscow" },
			new Date("2027-01-01T12:00:00.000Z"),
		);
		assert.equal(onTime, "⏰ Напоминание:\n\nВыпить воды");

		const almostLate = formatDueReminderMessage(
			{ text: "Выпить воды", remindAt, hasTime: true, timezone: "Europe/Moscow" },
			new Date("2027-01-01T12:04:59.000Z"),
		);
		assert.equal(almostLate, "⏰ Напоминание:\n\nВыпить воды");
	});

	it("adds formatted delay notice in user timezone after 5m or multi-day server downtime", () => {
		const remindAt = new Date("2027-01-01T12:00:00.000Z");

		const fiveMinLate = formatDueReminderMessage(
			{ text: "Созвон", remindAt, hasTime: true, timezone: "Europe/Moscow" },
			new Date("2027-01-01T12:05:00.000Z"),
		);
		assert.match(fiveMinLate, /⏰ Напоминание:\n\nСозвон/);
		assert.match(
			fiveMinLate,
			/⏱ Планировалось на 01\.01\.2027 в 15:00 \(отправлено с задержкой\)/,
		);

		// Multi-week downtime with date-only reminder (hasTime = false)
		const twoWeeksLate = formatDueReminderMessage(
			{
				text: "Продлить домен",
				remindAt: new Date("2027-01-01T04:00:00.000Z"),
				hasTime: false,
				timezone: "Asia/Yekaterinburg",
			},
			new Date("2027-01-15T10:00:00.000Z"),
		);
		assert.match(
			twoWeeksLate,
			/⏱ Планировалось на 01\.01\.2027 \(в 09:00 по умолчанию\) \(отправлено с задержкой\)/,
		);
	});

	it("truncates oversized body to never exceed Telegram 4096-char limit while keeping header and delay notice", () => {
		const oversizedText = "А".repeat(6_000);
		const remindAt = new Date("2027-01-01T12:00:00.000Z");

		const onTime = formatDueReminderMessage(
			{ text: oversizedText, remindAt, hasTime: true, timezone: "UTC" },
			new Date("2027-01-01T12:00:10.000Z"),
		);
		assert.equal(onTime.length, TELEGRAM_MAX_MESSAGE_LENGTH);
		assert.ok(onTime.startsWith("⏰ Напоминание:\n\n"));
		assert.ok(onTime.endsWith("…"));

		const delayed = formatDueReminderMessage(
			{ text: oversizedText, remindAt, hasTime: true, timezone: "UTC" },
			new Date("2027-01-01T14:00:00.000Z"),
		);
		assert.equal(delayed.length, TELEGRAM_MAX_MESSAGE_LENGTH);
		assert.ok(delayed.startsWith("⏰ Напоминание:\n\n"));
		assert.match(
			delayed,
			/…\n\n⏱ Планировалось на 01\.01\.2027 в 12:00 \(отправлено с задержкой\)$/,
		);
	});

	it("includes recurrence schedule footer for recurring reminders while staying within 4096-char limit", () => {
		const remindAt = new Date("2027-01-01T17:00:00.000Z");
		const recurrence = {
			frequency: "DAILY" as const,
			interval: 1,
			daysOfWeek: [],
			dayOfMonth: null,
			month: null,
			time: "20:00",
		};

		const regular = formatDueReminderMessage(
			{
				text: "Дать кошке витамины",
				remindAt,
				hasTime: true,
				timezone: "Europe/Moscow",
				recurrence,
			},
			new Date("2027-01-01T17:00:05.000Z"),
		);
		assert.equal(
			regular,
			"⏰ Напоминание:\n\nДать кошке витамины\n\n🔁 Повторяется: каждый день в 20:00",
		);

		const oversized = formatDueReminderMessage(
			{
				text: "Б".repeat(5_000),
				remindAt,
				hasTime: true,
				timezone: "Europe/Moscow",
				recurrence,
			},
			new Date("2027-01-01T17:00:05.000Z"),
		);
		assert.equal(oversized.length, TELEGRAM_MAX_MESSAGE_LENGTH);
		assert.ok(oversized.endsWith("…\n\n🔁 Повторяется: каждый день в 20:00"));
	});
});
