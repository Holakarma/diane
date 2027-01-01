import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	MarkReminderSentUseCase,
	RecordReminderDeliveryFailureUseCase,
	RecordReminderFailureInput,
} from "../../../application";
import { ReminderDeliveredEvent, ReminderDeliveryFailedEvent } from "../../../domain";
import { ReminderDeliveryResultListener } from "../reminder-delivery-result.listener";

describe("ReminderDeliveryResultListener", () => {
	it("marks reminder as SENT on DELIVERED event", async () => {
		const markedIds: string[] = [];
		const markSent = {
			execute: async (id: string) => {
				markedIds.push(id);
			},
		} as unknown as MarkReminderSentUseCase;
		const recordFailure = {} as unknown as RecordReminderDeliveryFailureUseCase;

		const listener = new ReminderDeliveryResultListener(markSent, recordFailure);
		await listener.handleDelivered(new ReminderDeliveredEvent("rem-1"));

		assert.deepEqual(markedIds, ["rem-1"]);
	});

	it("swallows DB error in handleDelivered without throwing unhandled rejection", async () => {
		const markSent = {
			execute: async () => {
				throw new Error("Postgres connection lost");
			},
		} as unknown as MarkReminderSentUseCase;
		const recordFailure = {} as unknown as RecordReminderDeliveryFailureUseCase;

		const listener = new ReminderDeliveryResultListener(markSent, recordFailure);
		await assert.doesNotReject(() =>
			listener.handleDelivered(new ReminderDeliveredEvent("rem-1")),
		);
	});

	it("forwards retryable and permanent failure details to RecordReminderDeliveryFailureUseCase", async () => {
		const receivedInputs: RecordReminderFailureInput[] = [];
		const markSent = {} as unknown as MarkReminderSentUseCase;
		const recordFailure = {
			execute: async (input: RecordReminderFailureInput) => {
				receivedInputs.push(input);
				if (input.retryable) {
					return {
						status: "PENDING" as const,
						attempts: 1,
						nextAttemptAt: new Date("2027-01-01T12:00:30.000Z"),
					};
				}
				return { status: "FAILED" as const, attempts: 1, nextAttemptAt: null };
			},
		} as unknown as RecordReminderDeliveryFailureUseCase;

		const listener = new ReminderDeliveryResultListener(markSent, recordFailure);
		await listener.handleDeliveryFailed(
			new ReminderDeliveryFailedEvent("rem-1", "429: Too Many Requests", true, 12_000),
		);
		await listener.handleDeliveryFailed(
			new ReminderDeliveryFailedEvent("rem-2", "403: bot blocked", false),
		);

		assert.deepEqual(receivedInputs, [
			{
				reminderId: "rem-1",
				reason: "429: Too Many Requests",
				retryable: true,
				retryAfterMs: 12_000,
			},
			{
				reminderId: "rem-2",
				reason: "403: bot blocked",
				retryable: false,
				retryAfterMs: undefined,
			},
		]);
	});

	it("swallows DB error in handleDeliveryFailed without breaking event bus or batch", async () => {
		const markSent = {} as unknown as MarkReminderSentUseCase;
		const recordFailure = {
			execute: async () => {
				throw new Error("Postgres timeout");
			},
		} as unknown as RecordReminderDeliveryFailureUseCase;

		const listener = new ReminderDeliveryResultListener(markSent, recordFailure);
		await assert.doesNotReject(() =>
			listener.handleDeliveryFailed(new ReminderDeliveryFailedEvent("rem-1", "503", true)),
		);
	});
});
