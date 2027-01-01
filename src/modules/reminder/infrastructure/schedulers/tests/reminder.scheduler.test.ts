import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DispatchDueRemindersUseCase, RecoverStuckRemindersUseCase } from "../../../application";
import { ReminderScheduler } from "../reminder.scheduler";

describe("ReminderScheduler", () => {
	it("does not crash app startup in onModuleInit when database is temporarily unavailable", async () => {
		const recover = {
			execute: async () => {
				throw new Error("ECONNREFUSED postgres:5432");
			},
		} as unknown as RecoverStuckRemindersUseCase;
		const dispatch = { execute: async () => 0 } as unknown as DispatchDueRemindersUseCase;

		const scheduler = new ReminderScheduler(recover, dispatch);
		await assert.doesNotReject(() => scheduler.onModuleInit());
	});

	it("runs periodic lease recovery BEFORE dispatching due reminders on every tick", async () => {
		const callOrder: string[] = [];
		const recover = {
			execute: async () => {
				callOrder.push("recover");
				return 1;
			},
		} as unknown as RecoverStuckRemindersUseCase;
		const dispatch = {
			execute: async () => {
				callOrder.push("dispatch");
				return 2;
			},
		} as unknown as DispatchDueRemindersUseCase;

		const scheduler = new ReminderScheduler(recover, dispatch);
		await scheduler.handleDueReminders();
		await scheduler.handleDueReminders();

		assert.deepEqual(callOrder, ["recover", "dispatch", "recover", "dispatch"]);
	});

	it("skips overlapping ticks while a tick is running, and recovers cleanly after a tick throws", async () => {
		let dispatchCalls = 0;
		let releaseFirstTick!: () => void;
		let notifyStarted!: () => void;
		const started = new Promise<void>((resolve) => {
			notifyStarted = resolve;
		});

		const recover = { execute: async () => 0 } as unknown as RecoverStuckRemindersUseCase;
		const dispatch = {
			execute: async () => {
				dispatchCalls++;
				if (dispatchCalls === 1) {
					notifyStarted();
					await new Promise<void>((resolve) => {
						releaseFirstTick = resolve;
					});
					throw new Error("Transient DB error");
				}
				return 1;
			},
		} as unknown as DispatchDueRemindersUseCase;

		const scheduler = new ReminderScheduler(recover, dispatch);
		const firstTick = scheduler.handleDueReminders();
		await started;

		// Overlapping tick must be skipped
		await scheduler.handleDueReminders();
		assert.equal(dispatchCalls, 1);

		releaseFirstTick();
		await firstTick;

		// Next tick runs normally after failure in first tick
		await scheduler.handleDueReminders();
		assert.equal(dispatchCalls, 2);
	});

	it("drains active tick on SIGTERM and blocks new ticks during shutdown", async () => {
		let releaseTick!: () => void;
		let notifyStarted!: () => void;
		const started = new Promise<void>((resolve) => {
			notifyStarted = resolve;
		});
		let tickCompleted = false;
		let dispatchCount = 0;

		const recover = { execute: async () => 0 } as unknown as RecoverStuckRemindersUseCase;
		const dispatch = {
			execute: async () => {
				dispatchCount++;
				notifyStarted();
				await new Promise<void>((resolve) => {
					releaseTick = resolve;
				});
				tickCompleted = true;
				return 1;
			},
		} as unknown as DispatchDueRemindersUseCase;

		const scheduler = new ReminderScheduler(recover, dispatch);
		const tickPromise = scheduler.handleDueReminders();
		await started;

		let shutdownResolved = false;
		const shutdownPromise = scheduler.beforeApplicationShutdown("SIGTERM").then(() => {
			shutdownResolved = true;
		});

		// Yield microtasks: shutdown MUST still be waiting for active tick
		await Promise.resolve();
		assert.equal(shutdownResolved, false);

		// New cron trigger during shutdown must be ignored
		await scheduler.handleDueReminders();
		assert.equal(dispatchCount, 1);

		releaseTick();
		await Promise.all([tickPromise, shutdownPromise]);

		assert.equal(tickCompleted, true);
		assert.equal(shutdownResolved, true);

		// After shutdown, ticks stay blocked
		await scheduler.handleDueReminders();
		assert.equal(dispatchCount, 1);
	});

	it("resolves beforeApplicationShutdown immediately when no tick is active", async () => {
		const recover = { execute: async () => 0 } as unknown as RecoverStuckRemindersUseCase;
		const dispatch = { execute: async () => 0 } as unknown as DispatchDueRemindersUseCase;

		const scheduler = new ReminderScheduler(recover, dispatch);
		await assert.doesNotReject(() => scheduler.beforeApplicationShutdown("SIGINT"));
	});
});
