import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseChatIntent } from "../parse-chat-intent";

describe("parseChatIntent", () => {
	it("parses strict JSON intent payloads regardless of whitespace or casing", () => {
		assert.equal(parseChatIntent('{"intent":"question"}'), "question");
		assert.equal(parseChatIntent('{"intent":"reminder"}'), "reminder");
		assert.equal(parseChatIntent('  { "intent" : " REMINDER " }  '), "reminder");
		assert.equal(parseChatIntent('{"intent":"Question","extra":true}'), "question");
	});

	it("extracts JSON wrapped in markdown code fences or surrounding text", () => {
		assert.equal(parseChatIntent('```json\n{"intent": "reminder"}\n```'), "reminder");
		assert.equal(parseChatIntent('```\n{"intent": "question"}\n```'), "question");
		assert.equal(parseChatIntent('Результат: {"intent": "reminder"}'), "reminder");
	});

	it("accepts clean bare intent labels when model omits JSON object wrapper", () => {
		assert.equal(parseChatIntent("reminder"), "reminder");
		assert.equal(parseChatIntent("QUESTION."), "question");
		assert.equal(parseChatIntent('"reminder"'), "reminder");
	});

	it("returns null on empty, malformed, unknown, or ambiguous free-prose outputs", () => {
		assert.equal(parseChatIntent(null), null);
		assert.equal(parseChatIntent(undefined), null);
		assert.equal(parseChatIntent("   "), null);
		assert.equal(parseChatIntent("{}"), null);
		assert.equal(parseChatIntent('{"intent":"unknown"}'), null);
		assert.equal(parseChatIntent('{"intent":123}'), null);
		assert.equal(parseChatIntent("{broken json"), null);
		assert.equal(parseChatIntent("Not a question, probably a reminder"), null);
	});
});
