import { Injectable } from "@nestjs/common";
import { normalizeTimeZone } from "@/shared";
import { DEFAULT_REMINDER_TIME } from "../../constants";
import { ReminderEntity, ReminderRecurrence, ReminderRepository } from "../../domain";
import {
	extractLocalDateAndTime,
	resolveOneTimeSchedule,
	resolveRecurringSchedule,
	validateReminderText,
} from "../../utils";
import { ReminderScheduleMode, UpdateReminderInput } from "../dto";

interface ResolvedScheduleUpdate {
	remindAt: Date;
	hasTime: boolean;
	recurrence: ReminderRecurrence | null;
}

@Injectable()
export class UpdateReminderUseCase {
	constructor(private readonly reminderRepository: ReminderRepository) {}

	async execute(input: UpdateReminderInput): Promise<ReminderEntity | null> {
		const existing = await this.reminderRepository.findById(input.reminderId);
		if (!existing || existing.userId !== input.userId || existing.status !== "PENDING") {
			return null;
		}

		const nextText =
			input.text !== undefined ? validateReminderText(input.text) : existing.text;
		const timezone = normalizeTimeZone(input.timezone);
		const now = input.now ?? new Date();
		const targetMode = this.resolveTargetMode(existing, input);

		const schedule =
			targetMode === "RECURRING"
				? this.resolveRecurringUpdate(existing, input, timezone, now)
				: this.resolveOneTimeUpdate(existing, input, timezone, now);

		return this.reminderRepository.updatePending({
			reminderId: existing.id,
			userId: input.userId,
			text: nextText,
			remindAt: schedule.remindAt,
			hasTime: schedule.hasTime,
			recurrence: schedule.recurrence,
		});
	}

	private resolveTargetMode(
		existing: ReminderEntity,
		input: UpdateReminderInput,
	): ReminderScheduleMode {
		if (input.mode) {
			return input.mode;
		}
		if (input.recurrence) {
			return "RECURRING";
		}
		return existing.recurrence ? "RECURRING" : "ONE_TIME";
	}

	private resolveOneTimeUpdate(
		existing: ReminderEntity,
		input: UpdateReminderInput,
		timezone: string,
		now: Date,
	): ResolvedScheduleUpdate {
		const scheduleUnchanged =
			existing.recurrence === null && input.date === undefined && input.time === undefined;
		if (scheduleUnchanged) {
			return { remindAt: existing.remindAt, hasTime: existing.hasTime, recurrence: null };
		}

		const existingLocal = extractLocalDateAndTime(existing.remindAt, timezone);
		const effectiveDate = input.date?.trim() || existingLocal.date;
		const effectiveTime = this.resolveOneTimeEffectiveTime(existing, input, existingLocal.time);
		const resolved = resolveOneTimeSchedule(effectiveDate, effectiveTime, timezone, now);

		return { remindAt: resolved.remindAt, hasTime: resolved.hasTime, recurrence: null };
	}

	private resolveOneTimeEffectiveTime(
		existing: ReminderEntity,
		input: UpdateReminderInput,
		existingLocalTime: string,
	): string | null {
		if (input.time !== undefined) {
			return input.time;
		}
		if (existing.recurrence) {
			return existing.recurrence.time;
		}
		return existing.hasTime ? existingLocalTime : null;
	}

	private resolveRecurringUpdate(
		existing: ReminderEntity,
		input: UpdateReminderInput,
		timezone: string,
		now: Date,
	): ResolvedScheduleUpdate {
		const scheduleUnchanged =
			existing.recurrence !== null &&
			input.recurrence === undefined &&
			input.time === undefined &&
			input.date === undefined;
		if (scheduleUnchanged) {
			return {
				remindAt: existing.remindAt,
				hasTime: existing.hasTime,
				recurrence: existing.recurrence,
			};
		}

		const baseRecurrence = input.recurrence ?? existing.recurrence;
		if (!baseRecurrence) {
			throw new Error("Для регулярного напоминания укажите периодичность (frequency).");
		}

		const existingLocal = extractLocalDateAndTime(existing.remindAt, timezone);
		const effectiveTime = this.resolveRecurringEffectiveTime(
			existing,
			input,
			existingLocal.time,
		);
		const resolved = resolveRecurringSchedule(baseRecurrence, {
			startDate: input.date,
			time: effectiveTime,
			timezone,
			now,
		});

		return {
			remindAt: resolved.remindAt,
			hasTime: resolved.hasTime,
			recurrence: resolved.recurrence,
		};
	}

	private resolveRecurringEffectiveTime(
		existing: ReminderEntity,
		input: UpdateReminderInput,
		existingLocalTime: string,
	): string {
		if (input.time?.trim()) {
			return input.time;
		}
		if (existing.recurrence) {
			return existing.recurrence.time;
		}
		return existing.hasTime ? existingLocalTime : DEFAULT_REMINDER_TIME;
	}
}
