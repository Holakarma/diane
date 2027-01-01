import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import { REMINDER_PROCESSING_LEASE_MS } from "../../../constants";
import { ReminderEntity, ReminderRepository } from "../../../domain";
import { RecoverStuckRemindersUseCase } from "../recover-stuck-reminders.use-case";

const createReminder = (overrides: Partial<ReminderEntity>): ReminderEntity => ({
	id: "rem-1",
	userId: "u1",
	chatId: "chat-1",
	text: "Test",
	remindAt: new Date("2027-01-01T11:00:00.000Z"),
	nextAttemptAt: new Date("2027-01-01T11:00:00.000Z"),
	hasTime: true,
	recurrence: null,
	status: "PROCESSING",
	attempts: 0,
	lockedAt: null,
	error: null,
	sentAt: null,
	createdAt: new Date("2027-01-01T10:00:00.000Z"),
	updatedAt: new Date("2027-01-01T11:00:00.000Z"),
	...overrides,
});

describe("RecoverStuckRemindersUseCase", () => {
	it("recovers crashed/stuck PROCESSING reminders with expired lease and spares active ones", async () => {
		const now = new Date("2027-01-01T12:00:00.000Z");
		const leaseMs = REMINDER_PROCESSING_LEASE_MS; // 2m -> cutoff is 11:58:00

		const items: ReminderEntity[] = [
			createReminder({
				id: "expired-locked",
				status: "PROCESSING",
				lockedAt: new Date("2027-01-01T11:57:59.000Z"),
			}),
			createReminder({
				id: "exact-boundary",
				status: "PROCESSING",
				lockedAt: new Date("2027-01-01T11:58:00.000Z"),
			}),
			createReminder({
				id: "active-in-flight",
				status: "PROCESSING",
				lockedAt: new Date("2027-01-01T11:59:30.000Z"),
			}),
			createReminder({
				id: "legacy-null-lock-expired",
				status: "PROCESSING",
				lockedAt: null,
				updatedAt: new Date("2027-01-01T11:50:00.000Z"),
			}),
			createReminder({
				id: "already-sent",
				status: "SENT",
				lockedAt: new Date("2027-01-01T11:00:00.000Z"),
			}),
			createReminder({
				id: "already-failed",
				status: "FAILED",
				lockedAt: null,
				updatedAt: new Date("2027-01-01T11:00:00.000Z"),
			}),
		];

		const capturedCutoffs: Date[] = [];
		const repository = {
			recoverStuckProcessing: async (leaseExpiredBefore: Date): Promise<number> => {
				capturedCutoffs.push(leaseExpiredBefore);
				let count = 0;
				for (const item of items) {
					if (
						item.status === "PROCESSING" &&
						((item.lockedAt !== null && item.lockedAt < leaseExpiredBefore) ||
							(item.lockedAt === null && item.updatedAt < leaseExpiredBefore))
					) {
						item.status = "PENDING";
						item.lockedAt = null;
						count++;
					}
				}
				return count;
			},
		} as unknown as ReminderRepository;

		const useCase = new RecoverStuckRemindersUseCase(repository);
		const recovered = await useCase.execute(now, leaseMs);

		assert.equal(capturedCutoffs[0]?.toISOString(), "2027-01-01T11:58:00.000Z");
		assert.equal(recovered, 2);
		assert.equal(items.find((i) => i.id === "expired-locked")?.status, "PENDING");
		assert.equal(items.find((i) => i.id === "expired-locked")?.lockedAt, null);
		assert.equal(items.find((i) => i.id === "legacy-null-lock-expired")?.status, "PENDING");
		// Active & boundary reminders stay untouched (no duplicate delivery on rolling deploy)
		assert.equal(items.find((i) => i.id === "exact-boundary")?.status, "PROCESSING");
		assert.equal(items.find((i) => i.id === "active-in-flight")?.status, "PROCESSING");
		// Terminal states never modified
		assert.equal(items.find((i) => i.id === "already-sent")?.status, "SENT");
		assert.equal(items.find((i) => i.id === "already-failed")?.status, "FAILED");
	});
});
