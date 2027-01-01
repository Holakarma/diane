import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sleep, withTimeout } from "../async";

describe("async utils", () => {
	it("resolves with operation result when completed before timeout", async () => {
		const result = await withTimeout(Promise.resolve("delivered"), 100, "Timed out");
		assert.equal(result, "delivered");
	});

	it("rejects with TimeoutError when promise hangs indefinitely (half-open socket)", async () => {
		await assert.rejects(
			() =>
				withTimeout(
					new Promise<void>(() => {
						// Intentionally unsettled
					}),
					25,
					"Telegram sendMessage timed out",
				),
			(error: unknown) => {
				assert.ok(error instanceof Error);
				assert.equal(error.name, "TimeoutError");
				assert.equal(error.message, "Telegram sendMessage timed out");
				return true;
			},
		);
	});

	it("propagates original error when operation fails before timeout", async () => {
		const original = new Error("ECONNRESET");
		await assert.rejects(() => withTimeout(Promise.reject(original), 100), /ECONNRESET/);
	});

	it("sleep waits at least the requested duration", async () => {
		const startedAt = Date.now();
		await sleep(20);
		assert.ok(Date.now() - startedAt >= 15);
	});
});
