import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	AssistantFacade,
	AssistantMessageReply,
	ProcessChatMessageOptions,
} from "@/modules/assistant";
import {
	GeminiApiKeyMissingError,
	GeminiFacade,
	GeminiInvalidApiKeyError,
	GeminiLocationUnsupportedError,
} from "@/modules/gemini";
import { ReminderFacade } from "@/modules/reminder";
import { UserEntity } from "@/modules/user";
import { SessionWithScenes, TextMessageContext } from "../../../../shared";
import { ChatMessageHandler } from "../chat-message.handler";

const testUser: UserEntity = {
	id: "u1",
	username: "tester",
	telegramId: "12345",
	timezone: "Europe/Moscow",
	createdAt: new Date("2027-01-01T00:00:00.000Z"),
};

const createCtx = (
	text: string,
	options?: {
		activeScene?: string;
		replyToMessage?: { message_id: number; text?: string };
		sentMessageId?: number;
	},
) => {
	const replies: string[] = [];
	const ctx = {
		message: {
			text,
			...(options?.replyToMessage ? { reply_to_message: options.replyToMessage } : {}),
		},
		chat: { id: 12345 },
		session: options?.activeScene
			? ({ __scenes: { current: options.activeScene } } as SessionWithScenes)
			: {},
		sendChatAction: async () => true,
		reply: async (msg: string) => {
			replies.push(msg);
			return { message_id: options?.sentMessageId ?? 900 + replies.length };
		},
	} as unknown as TextMessageContext;
	return { ctx, replies };
};

describe("ChatMessageHandler", () => {
	it("skips slash commands (including removed /ask), blank messages, and active wizard scenes", async () => {
		let calls = 0;
		const assistantFacade = {
			processMessage: async (): Promise<AssistantMessageReply> => {
				calls++;
				return { intent: "question", text: "ok", affectedReminderIds: [] };
			},
		} as unknown as AssistantFacade;
		const reminderFacade = {} as unknown as ReminderFacade;
		const geminiFacade = {} as unknown as GeminiFacade;
		const handler = new ChatMessageHandler(assistantFacade, reminderFacade, geminiFacade);

		const slash = createCtx("/ask сколько будет 2+2");
		await handler.handleText(slash.ctx, testUser);

		const blank = createCtx("   ");
		await handler.handleText(blank.ctx, testUser);

		const inScene = createCtx("обычный текст", { activeScene: "s3-connect" });
		await handler.handleText(inScene.ctx, testUser);

		assert.equal(calls, 0);
		assert.equal(slash.replies.length, 0);
		assert.equal(blank.replies.length, 0);
		assert.equal(inScene.replies.length, 0);
	});

	it("prompts to connect Gemini on GeminiApiKeyMissingError and to update key on GeminiInvalidApiKeyError", async () => {
		const missingHandler = new ChatMessageHandler(
			{
				processMessage: async () => {
					throw new GeminiApiKeyMissingError();
				},
			} as unknown as AssistantFacade,
			{} as unknown as ReminderFacade,
			{} as unknown as GeminiFacade,
		);
		const missing = createCtx("Что такое REST?");
		await missingHandler.handleText(missing.ctx, testUser);
		assert.equal(missing.replies.length, 1);
		assert.match(missing.replies[0], /\/gemini_connect/);

		const invalidHandler = new ChatMessageHandler(
			{
				processMessage: async () => {
					throw new GeminiInvalidApiKeyError("API key expired");
				},
			} as unknown as AssistantFacade,
			{} as unknown as ReminderFacade,
			{} as unknown as GeminiFacade,
		);
		const invalid = createCtx("Что такое REST?");
		await invalidHandler.handleText(invalid.ctx, testUser);
		assert.equal(invalid.replies.length, 1);
		assert.match(invalid.replies[0], /недействителен или отозван/);
		assert.match(invalid.replies[0], /\/gemini_connect/);
	});

	it("forwards reply_to_message context and links sent confirmation message to affected reminders", async () => {
		const receivedOptions: Array<ProcessChatMessageOptions | undefined> = [];
		const linkCalls: Array<{
			userId: string;
			chatId: string;
			messageId: string;
			reminderIds: string[];
		}> = [];

		const assistantFacade = {
			processMessage: async (
				_user: UserEntity,
				_chatId: string,
				_text: string,
				options?: ProcessChatMessageOptions,
			): Promise<AssistantMessageReply> => {
				receivedOptions.push(options);
				return {
					intent: "reminder",
					text: "Перенёс на завтра в 10:00. Подходит?",
					affectedReminderIds: ["rem-1"],
				};
			},
		} as unknown as AssistantFacade;
		const reminderFacade = {
			linkMessage: async (
				userId: string,
				chatId: string,
				messageId: string,
				reminderIds: string[],
			) => {
				linkCalls.push({ userId, chatId, messageId, reminderIds });
			},
		} as unknown as ReminderFacade;
		const geminiFacade = {} as unknown as GeminiFacade;
		const handler = new ChatMessageHandler(assistantFacade, reminderFacade, geminiFacade);

		const { ctx, replies } = createCtx("перенеси на завтра в 10:00", {
			replyToMessage: {
				message_id: 777,
				text: "Поставил разовое напоминание на 19:00. Подходит?",
			},
			sentMessageId: 888,
		});
		await handler.handleText(ctx, testUser);

		assert.deepEqual(receivedOptions[0], {
			replyContext: {
				replyToMessageId: "777",
				replyToMessageText: "Поставил разовое напоминание на 19:00. Подходит?",
			},
		});
		assert.equal(replies[0], "Перенёс на завтра в 10:00. Подходит?");
		assert.deepEqual(linkCalls, [
			{ userId: "u1", chatId: "12345", messageId: "888", reminderIds: ["rem-1"] },
		]);
	});

	it("does not send a duplicate error reply if linking the confirmation message fails after reply succeeded", async () => {
		const assistantFacade = {
			processMessage: async (): Promise<AssistantMessageReply> => ({
				intent: "reminder",
				text: "Поставил напоминание на 19:00. Подходит?",
				affectedReminderIds: ["rem-1"],
			}),
		} as unknown as AssistantFacade;
		const reminderFacade = {
			linkMessage: async () => {
				throw new Error("DB transient error");
			},
		} as unknown as ReminderFacade;
		const geminiFacade = {} as unknown as GeminiFacade;
		const handler = new ChatMessageHandler(assistantFacade, reminderFacade, geminiFacade);

		const { ctx, replies } = createCtx("напомни купить молоко");
		await handler.handleText(ctx, testUser);

		assert.deepEqual(replies, ["Поставил напоминание на 19:00. Подходит?"]);
	});

	it("replies with empty-response notice when Gemini returns blank text", async () => {
		const assistantFacade = {
			processMessage: async (): Promise<AssistantMessageReply> => ({
				intent: "question",
				text: "",
				affectedReminderIds: [],
			}),
		} as unknown as AssistantFacade;
		const reminderFacade = {} as unknown as ReminderFacade;
		const geminiFacade = {} as unknown as GeminiFacade;
		const handler = new ChatMessageHandler(assistantFacade, reminderFacade, geminiFacade);

		const { ctx, replies } = createCtx("Привет");
		await handler.handleText(ctx, testUser);

		assert.equal(replies.length, 1);
		assert.match(replies[0], /пустой ответ/);
	});

	it("formats proxy instructions on GeminiLocationUnsupportedError", async () => {
		const assistantFacade = {
			processMessage: async (): Promise<AssistantMessageReply> => {
				throw new GeminiLocationUnsupportedError();
			},
		} as unknown as AssistantFacade;
		const reminderFacade = {} as unknown as ReminderFacade;
		const geminiFacade = {
			findByUserId: async () => ({
				id: "g1",
				userId: "u1",
				apiKey: "key",
				proxyUrl: null,
				proxyEnabled: false,
				validationStatus: "LOCATION_UNSUPPORTED" as const,
				validationError: null,
				validatedAt: new Date(),
			}),
		} as unknown as GeminiFacade;
		const handler = new ChatMessageHandler(assistantFacade, reminderFacade, geminiFacade);

		const { ctx, replies } = createCtx("Напомни завтра позвонить");
		await handler.handleText(ctx, testUser);

		assert.equal(replies.length, 1);
		assert.match(replies[0], /\/gemini_proxy/);
	});
});
