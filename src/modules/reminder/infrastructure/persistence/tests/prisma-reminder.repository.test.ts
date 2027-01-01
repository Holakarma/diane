import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PrismaService } from "@/infrastructure";
import { PrismaReminderRepository } from "../prisma-reminder.repository";

describe("PrismaReminderRepository", () => {
	it("sets nextAttemptAt = remindAt, attempts = 0, lockedAt = null on create", async () => {
		const capturedCreateArgs: Array<Record<string, unknown>> = [];
		const remindAt = new Date("2027-01-05T10:00:00.000Z");

		const prismaMock = {
			reminder: {
				create: async (args: { data: Record<string, unknown> }) => {
					capturedCreateArgs.push(args.data);
					return {
						id: "rem-1",
						...args.data,
						error: null,
						sentAt: null,
						createdAt: remindAt,
						updatedAt: remindAt,
					};
				},
			},
		} as unknown as PrismaService;

		const repo = new PrismaReminderRepository(prismaMock);
		const created = await repo.create({
			userId: "u1",
			chatId: "c1",
			text: "Тест",
			remindAt,
			hasTime: true,
		});

		assert.equal(created.status, "PENDING");
		assert.equal(capturedCreateArgs[0]?.nextAttemptAt, remindAt);
		assert.equal(capturedCreateArgs[0]?.attempts, 0);
		assert.equal(capturedCreateArgs[0]?.lockedAt, null);
	});

	it("uses atomic FOR UPDATE SKIP LOCKED SQL in claimDueReminders and maps returned rows", async () => {
		let capturedSqlText = "";
		let capturedValues: unknown[] = [];
		const now = new Date("2027-01-05T10:05:00.000Z");

		const prismaMock = {
			$queryRaw: async (query: { strings?: readonly string[]; values?: unknown[] }) => {
				capturedSqlText = (query.strings ?? []).join("?");
				capturedValues = query.values ?? [];
				return [
					{
						id: "rem-1",
						userId: "u1",
						chatId: "chat-1",
						text: "Созвон",
						remindAt: "2027-01-05T10:00:00.000Z",
						nextAttemptAt: "2027-01-05T10:00:00.000Z",
						hasTime: true,
						recurrenceFrequency: "WEEKLY",
						recurrenceInterval: 1,
						recurrenceDaysOfWeek: [4],
						recurrenceDayOfMonth: null,
						recurrenceMonth: null,
						recurrenceTime: "09:00",
						status: "PROCESSING",
						attempts: 1,
						lockedAt: now.toISOString(),
						error: "prev error",
						sentAt: null,
						createdAt: "2027-01-04T10:00:00.000Z",
						updatedAt: now.toISOString(),
						userTimezone: "Asia/Yekaterinburg",
					},
				];
			},
		} as unknown as PrismaService;

		const repo = new PrismaReminderRepository(prismaMock);
		const claimed = await repo.claimDueReminders(now, 25);

		assert.match(capturedSqlText, /FOR UPDATE SKIP LOCKED/);
		assert.match(capturedSqlText, /next_attempt_at <=/);
		assert.match(capturedSqlText, /locked_at =/);
		assert.equal(capturedValues[0], now);
		assert.equal(capturedValues[1], 25);
		assert.equal(claimed.length, 1);
		assert.equal(claimed[0].userTimezone, "Asia/Yekaterinburg");
		assert.deepEqual(claimed[0].recurrence, {
			frequency: "WEEKLY",
			interval: 1,
			daysOfWeek: [4],
			dayOfMonth: null,
			month: null,
			time: "09:00",
		});
		assert.ok(claimed[0].remindAt instanceof Date);
		assert.ok(claimed[0].lockedAt instanceof Date);
	});

	it("atomically reschedules recurring reminder only while PROCESSING and clears lock/attempts/error", async () => {
		const updateManyCalls: Array<{ where: unknown; data: unknown }> = [];
		const prismaMock = {
			reminder: {
				updateMany: async (args: { where: unknown; data: unknown }) => {
					updateManyCalls.push(args);
					return { count: 1 };
				},
			},
		} as unknown as PrismaService;

		const repo = new PrismaReminderRepository(prismaMock);
		const sentAt = new Date("2027-01-07T06:00:05.000Z");
		const nextRemindAt = new Date("2027-01-14T06:00:00.000Z");

		const updated = await repo.rescheduleNextOccurrence({
			reminderId: "rem-rec",
			nextRemindAt,
			sentAt,
		});

		assert.equal(updated, true);
		assert.deepEqual(updateManyCalls[0], {
			where: { id: "rem-rec", status: "PROCESSING", recurrenceFrequency: { not: null } },
			data: {
				status: "PENDING",
				remindAt: nextRemindAt,
				nextAttemptAt: nextRemindAt,
				sentAt,
				attempts: 0,
				lockedAt: null,
				error: null,
			},
		});
	});

	it("clears lockedAt on markSent, scheduleRetry, and markFailed", async () => {
		const updates: Array<{ where: unknown; data: Record<string, unknown> }> = [];
		const prismaMock = {
			reminder: {
				update: async (args: { where: unknown; data: Record<string, unknown> }) => {
					updates.push(args);
					return {};
				},
			},
		} as unknown as PrismaService;

		const repo = new PrismaReminderRepository(prismaMock);
		const now = new Date("2027-01-05T10:00:00.000Z");
		const nextAttemptAt = new Date("2027-01-05T10:02:00.000Z");

		await repo.markSent("rem-1", now);
		await repo.scheduleRetry({ reminderId: "rem-2", attempts: 2, nextAttemptAt, error: "503" });
		await repo.markFailed({ reminderId: "rem-3", attempts: 6, error: "403" });

		assert.deepEqual(updates[0].data, {
			status: "SENT",
			sentAt: now,
			lockedAt: null,
			error: null,
		});
		assert.deepEqual(updates[1].data, {
			status: "PENDING",
			attempts: 2,
			nextAttemptAt,
			lockedAt: null,
			error: "503",
		});
		assert.deepEqual(updates[2].data, {
			status: "FAILED",
			attempts: 6,
			lockedAt: null,
			error: "403",
		});
	});

	it("recovers expired PROCESSING locks (including null lockedAt fallback) and retries user FAILED items", async () => {
		const updateManyCalls: Array<{ where: unknown; data: unknown }> = [];
		const prismaMock = {
			reminder: {
				updateMany: async (args: { where: unknown; data: unknown }) => {
					updateManyCalls.push(args);
					return { count: 3 };
				},
			},
		} as unknown as PrismaService;

		const repo = new PrismaReminderRepository(prismaMock);
		const cutoff = new Date("2027-01-05T10:00:00.000Z");

		const recovered = await repo.recoverStuckProcessing(cutoff);
		assert.equal(recovered, 3);
		assert.deepEqual(updateManyCalls[0], {
			where: {
				status: "PROCESSING",
				OR: [{ lockedAt: { lt: cutoff } }, { lockedAt: null, updatedAt: { lt: cutoff } }],
			},
			data: { status: "PENDING", lockedAt: null },
		});

		const retried = await repo.retryFailedForUser("u1", cutoff);
		assert.equal(retried, 3);
		assert.deepEqual(updateManyCalls[1], {
			where: { userId: "u1", status: "FAILED" },
			data: {
				status: "PENDING",
				attempts: 0,
				nextAttemptAt: cutoff,
				lockedAt: null,
				error: null,
			},
		});
	});
});
