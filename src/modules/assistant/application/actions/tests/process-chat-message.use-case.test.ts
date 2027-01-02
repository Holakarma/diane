import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GeminiApiKeyMissingError, GeminiInvalidApiKeyError } from "@/modules/gemini";
import {
	ProcessReminderMessageOptions,
	ReminderAssistantReply,
	ReminderEntity,
	ReminderFacade,
	ReminderUserContext,
} from "@/modules/reminder";
import {
	LlmApiKeyValidatorPort,
	LlmTextGenerationOptions,
	LlmTextGenerationPort,
	LlmTextGenerationResult,
} from "@/shared";
import { ClassifyChatIntentUseCase } from "../classify-chat-intent.use-case";
import { ProcessChatMessageUseCase } from "../process-chat-message.use-case";

class FakeApiKeyValidator extends LlmApiKeyValidatorPort {
	public readonly checkedUserIds: string[] = [];

	constructor(private readonly errorToThrow?: Error) {
		super();
	}

	async ensureValidKey(userId: string): Promise<void> {
		this.checkedUserIds.push(userId);
		if (this.errorToThrow) {
			throw this.errorToThrow;
		}
	}
}

class FakeLlmTextGenerationPort extends LlmTextGenerationPort {
	public readonly calls: Array<{ userId: string; options: LlmTextGenerationOptions }> = [];
	private readonly responses: LlmTextGenerationResult[];

	constructor(responses: LlmTextGenerationResult[]) {
		super();
		this.responses = [...responses];
	}

	async generateText(
		userId: string,
		options: LlmTextGenerationOptions,
	): Promise<LlmTextGenerationResult> {
		this.calls.push({ userId, options });
		return this.responses.shift() ?? { text: "" };
	}
}

interface ReminderCall {
	user: ReminderUserContext;
	chatId: string;
	message: string;
	options?: ProcessReminderMessageOptions;
}

const makeLinkedReminder = (): ReminderEntity => ({
	id: "rem-linked-1",
	userId: "u1",
	chatId: "chat-1",
	text: "Купить молоко",
	remindAt: new Date("2027-01-02T16:00:00.000Z"),
	nextAttemptAt: new Date("2027-01-02T16:00:00.000Z"),
	hasTime: true,
	recurrence: null,
	status: "PENDING",
	attempts: 0,
	lockedAt: null,
	error: null,
	sentAt: null,
	createdAt: new Date("2027-01-02T09:00:00.000Z"),
	updatedAt: new Date("2027-01-02T09:00:00.000Z"),
});

const createFakeReminderFacade = (
	reply: ReminderAssistantReply,
	options?: {
		linkedByMessage?: Record<string, ReminderEntity[]>;
		pendingReminders?: ReminderEntity[];
	},
) => {
	const calls: ReminderCall[] = [];
	let listPendingCalls = 0;
	const facade = {
		listPending: async (): Promise<ReminderEntity[]> => {
			listPendingCalls++;
			return options?.pendingReminders ?? [];
		},
		findByMessage: async (
			_userId: string,
			_chatId: string,
			messageId: string,
		): Promise<ReminderEntity[]> => options?.linkedByMessage?.[messageId] ?? [],
		processMessage: async (
			user: ReminderUserContext,
			chatId: string,
			message: string,
			callOptions?: ProcessReminderMessageOptions,
		): Promise<ReminderAssistantReply> => {
			calls.push({ user, chatId, message, options: callOptions });
			return reply;
		},
	} as unknown as ReminderFacade;

	return { facade, calls, getListPendingCalls: () => listPendingCalls };
};

const testUser: ReminderUserContext = { id: "u1", timezone: "Europe/Moscow" };
const fixedNow = new Date("2027-01-02T09:00:00.000Z");

describe("ProcessChatMessageUseCase", () => {
	it("routes simple questions to direct text generation without calling reminder agent", async () => {
		const fakeLlm = new FakeLlmTextGenerationPort([
			{ text: '{"intent":"question"}' },
			{ text: "В Солнечной системе 8 планет." },
		]);
		const reminder = createFakeReminderFacade({ text: "unexpected", affectedReminderIds: [] });
		const validator = new FakeApiKeyValidator();
		const useCase = new ProcessChatMessageUseCase(
			validator,
			new ClassifyChatIntentUseCase(fakeLlm),
			fakeLlm,
			reminder.facade,
		);

		const result = await useCase.execute(
			testUser,
			"chat-1",
			"Сколько планет в Солнечной системе?",
			{ now: fixedNow },
		);

		assert.deepEqual(result, {
			intent: "question",
			text: "В Солнечной системе 8 планет.",
			affectedReminderIds: [],
		});
		assert.deepEqual(validator.checkedUserIds, ["u1"]);
		assert.equal(reminder.calls.length, 0);
		assert.equal(fakeLlm.calls.length, 2);
		assert.ok(fakeLlm.calls[0].options.responseSchema);
		assert.equal(fakeLlm.calls[1].options.responseSchema, undefined);
		assert.equal(fakeLlm.calls[1].options.input, "Сколько планет в Солнечной системе?");
	});

	it("routes reminder requests (including vague/muddled ones) to reminder agent and returns affectedReminderIds", async () => {
		const fakeLlm = new FakeLlmTextGenerationPort([{ text: '{"intent":"reminder"}' }]);
		const reminder = createFakeReminderFacade({
			text: "Поставил разовое напоминание на 02.01.2027 в 19:00. Подходит?",
			affectedReminderIds: ["rem-1"],
		});
		const useCase = new ProcessChatMessageUseCase(
			new FakeApiKeyValidator(),
			new ClassifyChatIntentUseCase(fakeLlm),
			fakeLlm,
			reminder.facade,
		);

		const vagueMessage = "надо не забыть сходить на почту, ну там на днях или когда-нибудь";
		const result = await useCase.execute(testUser, "chat-1", vagueMessage, { now: fixedNow });

		assert.deepEqual(result, {
			intent: "reminder",
			text: "Поставил разовое напоминание на 02.01.2027 в 19:00. Подходит?",
			affectedReminderIds: ["rem-1"],
		});
		assert.equal(fakeLlm.calls.length, 1);
		assert.equal(reminder.calls.length, 1);
		assert.deepEqual(reminder.calls[0], {
			user: testUser,
			chatId: "chat-1",
			message: vagueMessage,
			options: { now: fixedNow, replyContext: undefined, activeReminders: [] },
		});
	});

	it("provides active reminders to controller and forwards them to reminder agent for plain-message edits/deletes", async () => {
		const fakeLlm = new FakeLlmTextGenerationPort([{ text: '{"intent":"reminder"}' }]);
		const active = [makeLinkedReminder()];
		const reminder = createFakeReminderFacade(
			{
				text: "Перенёс «Купить молоко» на завтра в 10:00. Подходит?",
				affectedReminderIds: ["rem-linked-1"],
			},
			{ pendingReminders: active },
		);
		const useCase = new ProcessChatMessageUseCase(
			new FakeApiKeyValidator(),
			new ClassifyChatIntentUseCase(fakeLlm),
			fakeLlm,
			reminder.facade,
		);

		const result = await useCase.execute(
			testUser,
			"chat-1",
			"молоко лучше перенести на завтра в 10 утра",
			{ now: fixedNow },
		);

		assert.deepEqual(result, {
			intent: "reminder",
			text: "Перенёс «Купить молоко» на завтра в 10:00. Подходит?",
			affectedReminderIds: ["rem-linked-1"],
		});
		assert.equal(reminder.getListPendingCalls(), 1);
		assert.match(fakeLlm.calls[0]?.options.systemInstruction ?? "", /Купить молоко/);
		assert.deepEqual(reminder.calls[0]?.options?.activeReminders, active);
	});

	it("fast-paths replies to linked reminder messages directly to reminder agent without calling classifier", async () => {
		const fakeLlm = new FakeLlmTextGenerationPort([]);
		const linked = makeLinkedReminder();
		const reminder = createFakeReminderFacade(
			{ text: "Перенёс напоминание на 21:00. Подходит?", affectedReminderIds: [linked.id] },
			{ linkedByMessage: { "777": [linked] } },
		);
		const useCase = new ProcessChatMessageUseCase(
			new FakeApiKeyValidator(),
			new ClassifyChatIntentUseCase(fakeLlm),
			fakeLlm,
			reminder.facade,
		);

		const result = await useCase.execute(testUser, "chat-1", "лучше в 21:00", {
			now: fixedNow,
			replyContext: {
				replyToMessageId: "777",
				replyToMessageText: "Поставил напоминание на 19:00. Подходит?",
			},
		});

		assert.deepEqual(result, {
			intent: "reminder",
			text: "Перенёс напоминание на 21:00. Подходит?",
			affectedReminderIds: ["rem-linked-1"],
		});
		assert.equal(fakeLlm.calls.length, 0);
		assert.equal(reminder.calls.length, 1);
		assert.deepEqual(reminder.calls[0]?.options?.replyContext?.linkedReminders, [linked]);
	});

	it("passes quoted text to classifier and Q&A model when replying to a non-reminder message", async () => {
		const fakeLlm = new FakeLlmTextGenerationPort([
			{ text: '{"intent":"question"}' },
			{ text: "Подробнее про второй пункт..." },
		]);
		const reminder = createFakeReminderFacade({ text: "unexpected", affectedReminderIds: [] });
		const useCase = new ProcessChatMessageUseCase(
			new FakeApiKeyValidator(),
			new ClassifyChatIntentUseCase(fakeLlm),
			fakeLlm,
			reminder.facade,
		);

		const result = await useCase.execute(testUser, "chat-1", "Расскажи подробнее про второй", {
			now: fixedNow,
			replyContext: { replyToMessageId: "555", replyToMessageText: "1. REST 2. GraphQL" },
		});

		assert.equal(result.intent, "question");
		assert.equal(reminder.calls.length, 0);
		assert.match(fakeLlm.calls[0]?.options.input ?? "", /1\. REST 2\. GraphQL/);
		assert.match(fakeLlm.calls[1]?.options.input ?? "", /1\. REST 2\. GraphQL/);
	});

	it("falls back safely to reminder agent when classifier output is unparseable or empty", async () => {
		const fakeLlm = new FakeLlmTextGenerationPort([
			{ text: "не уверен, возможно напоминание" },
		]);
		const reminder = createFakeReminderFacade({
			text: "Поставил напоминание. Подходит?",
			affectedReminderIds: ["rem-2"],
		});
		const useCase = new ProcessChatMessageUseCase(
			new FakeApiKeyValidator(),
			new ClassifyChatIntentUseCase(fakeLlm),
			fakeLlm,
			reminder.facade,
		);

		const result = await useCase.execute(
			testUser,
			"chat-1",
			"напомни про отчёт когда-нибудь потом",
			{ now: fixedNow },
		);

		assert.deepEqual(result, {
			intent: "reminder",
			text: "Поставил напоминание. Подходит?",
			affectedReminderIds: ["rem-2"],
		});
		assert.equal(fakeLlm.calls.length, 1);
		assert.equal(reminder.calls.length, 1);
	});

	it("blocks execution via @RequireValidApiKey before querying reminders or calling LLM when key is missing or invalid", async () => {
		const fakeLlm = new FakeLlmTextGenerationPort([]);
		const reminder = createFakeReminderFacade({ text: "unexpected", affectedReminderIds: [] });

		const missingKeyUseCase = new ProcessChatMessageUseCase(
			new FakeApiKeyValidator(new GeminiApiKeyMissingError()),
			new ClassifyChatIntentUseCase(fakeLlm),
			fakeLlm,
			reminder.facade,
		);
		await assert.rejects(
			() => missingKeyUseCase.execute(testUser, "chat-1", "Привет", { now: fixedNow }),
			GeminiApiKeyMissingError,
		);

		const invalidKeyUseCase = new ProcessChatMessageUseCase(
			new FakeApiKeyValidator(new GeminiInvalidApiKeyError()),
			new ClassifyChatIntentUseCase(fakeLlm),
			fakeLlm,
			reminder.facade,
		);
		await assert.rejects(
			() => invalidKeyUseCase.execute(testUser, "chat-1", "Привет", { now: fixedNow }),
			GeminiInvalidApiKeyError,
		);

		assert.equal(fakeLlm.calls.length, 0);
		assert.equal(reminder.getListPendingCalls(), 0);
		assert.equal(reminder.calls.length, 0);
	});
});
