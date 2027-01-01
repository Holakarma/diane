import { Injectable, Logger } from "@nestjs/common";
import { EventEmitter2, OnEvent } from "@nestjs/event-emitter";
import { InjectBot } from "nestjs-telegraf";
import { Context, Telegraf } from "telegraf";
import {
	REMINDER_EVENTS,
	ReminderDeliveredEvent,
	ReminderDeliveryFailedEvent,
	ReminderDueEvent,
} from "@/modules/reminder";
import { withTimeout } from "@/shared";
import { TELEGRAM_SEND_TIMEOUT_MS } from "../constants";
import { classifyTelegramDeliveryError, formatDueReminderMessage } from "../helpers";

@Injectable()
export class ReminderDueListener {
	private readonly logger = new Logger(ReminderDueListener.name);

	constructor(
		@InjectBot() private readonly bot: Telegraf<Context>,
		private readonly eventEmitter: EventEmitter2,
	) {}

	@OnEvent(REMINDER_EVENTS.DUE)
	async handle(event: ReminderDueEvent): Promise<void> {
		const message = formatDueReminderMessage(event, new Date());
		let deliveryError: unknown = null;

		try {
			await withTimeout(
				this.bot.telegram.sendMessage(event.chatId, message),
				TELEGRAM_SEND_TIMEOUT_MS,
				`Telegram sendMessage timed out after ${TELEGRAM_SEND_TIMEOUT_MS}ms`,
			);
		} catch (error) {
			deliveryError = error;
		}

		if (deliveryError === null) {
			await this.emitSafe(
				REMINDER_EVENTS.DELIVERED,
				new ReminderDeliveredEvent(event.reminderId),
				`Reminder ${event.reminderId} was sent to Telegram, but failed to emit DELIVERED`,
			);
			return;
		}

		const classified = classifyTelegramDeliveryError(deliveryError);
		this.logger.warn(
			`Failed to deliver reminder ${event.reminderId} to chat ${event.chatId} (attempt ${event.attempt}, retryable=${classified.retryable}): ${classified.reason}`,
		);

		await this.emitSafe(
			REMINDER_EVENTS.DELIVERY_FAILED,
			new ReminderDeliveryFailedEvent(
				event.reminderId,
				classified.reason,
				classified.retryable,
				classified.retryAfterMs,
			),
			`Failed to emit DELIVERY_FAILED for reminder ${event.reminderId}`,
		);
	}

	private async emitSafe(eventName: string, payload: object, errorPrefix: string): Promise<void> {
		try {
			await this.eventEmitter.emitAsync(eventName, payload);
		} catch (error) {
			const reason = error instanceof Error ? error.message : String(error);
			this.logger.error(`${errorPrefix}: ${reason}`);
		}
	}
}
