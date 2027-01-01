import { ReminderRecurrence } from "../entities";

export const REMINDER_EVENTS = {
	DUE: "reminder.due",
	DELIVERED: "reminder.delivered",
	DELIVERY_FAILED: "reminder.delivery_failed",
} as const;

export class ReminderDueEvent {
	constructor(
		public readonly reminderId: string,
		public readonly chatId: string,
		public readonly text: string,
		public readonly remindAt: Date,
		public readonly hasTime: boolean,
		public readonly timezone: string,
		public readonly attempt: number,
		public readonly recurrence: ReminderRecurrence | null = null,
	) {}
}

export class ReminderDeliveredEvent {
	constructor(public readonly reminderId: string) {}
}

export class ReminderDeliveryFailedEvent {
	constructor(
		public readonly reminderId: string,
		public readonly reason: string,
		public readonly retryable = false,
		public readonly retryAfterMs?: number,
	) {}
}
