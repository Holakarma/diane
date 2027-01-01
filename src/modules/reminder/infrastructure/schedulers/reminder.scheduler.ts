import { BeforeApplicationShutdown, Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { withTimeout } from "@/shared";
import { DispatchDueRemindersUseCase, RecoverStuckRemindersUseCase } from "../../application";
import { REMINDER_CRON_EXPRESSION, REMINDER_SHUTDOWN_DRAIN_TIMEOUT_MS } from "../../constants";

@Injectable()
export class ReminderScheduler implements OnModuleInit, BeforeApplicationShutdown {
	private readonly logger = new Logger(ReminderScheduler.name);
	private activeTickPromise: Promise<void> | null = null;
	private isShuttingDown = false;

	constructor(
		private readonly recoverStuckRemindersUseCase: RecoverStuckRemindersUseCase,
		private readonly dispatchDueRemindersUseCase: DispatchDueRemindersUseCase,
	) {}

	async onModuleInit(): Promise<void> {
		try {
			await this.recoverExpiredLeases();
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			this.logger.error(`Initial stuck reminder recovery failed: ${message}`);
		}
	}

	async beforeApplicationShutdown(signal?: string): Promise<void> {
		this.isShuttingDown = true;
		if (!this.activeTickPromise) {
			return;
		}

		this.logger.log(
			`Draining active reminder tick before shutdown (signal=${signal ?? "unknown"})...`,
		);
		try {
			await withTimeout(
				this.activeTickPromise,
				REMINDER_SHUTDOWN_DRAIN_TIMEOUT_MS,
				`Reminder tick did not finish within ${REMINDER_SHUTDOWN_DRAIN_TIMEOUT_MS}ms`,
			);
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			this.logger.warn(`Shutdown drain warning: ${message}`);
		}
	}

	@Cron(REMINDER_CRON_EXPRESSION)
	async handleDueReminders(): Promise<void> {
		if (this.isShuttingDown || this.activeTickPromise) {
			return;
		}

		const tickPromise = this.runTick();
		this.activeTickPromise = tickPromise;
		try {
			await tickPromise;
		} finally {
			if (this.activeTickPromise === tickPromise) {
				this.activeTickPromise = null;
			}
		}
	}

	private async runTick(): Promise<void> {
		try {
			await this.recoverExpiredLeases();
			await this.dispatchDueRemindersUseCase.execute({ now: new Date() });
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			this.logger.error(`Reminder polling tick failed: ${message}`);
		}
	}

	private async recoverExpiredLeases(): Promise<void> {
		const recovered = await this.recoverStuckRemindersUseCase.execute(new Date());
		if (recovered > 0) {
			this.logger.warn(`Recovered ${recovered} stuck reminder(s) with expired lease.`);
		}
	}
}
