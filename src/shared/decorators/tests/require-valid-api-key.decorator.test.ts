import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import { HasLlmApiKeyValidator, LlmApiKeyValidatorPort } from "../../ports";
import { RequireValidApiKey } from "../require-valid-api-key.decorator";

class FakeValidator extends LlmApiKeyValidatorPort {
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

class SampleService implements HasLlmApiKeyValidator {
	public callCount = 0;

	constructor(readonly apiKeyValidator: LlmApiKeyValidatorPort) {}

	@RequireValidApiKey()
	async runWithId(userId: string, payload: string): Promise<string> {
		this.callCount++;
		return `${userId}:${payload}`;
	}

	@RequireValidApiKey()
	async runWithUserObject(user: { id: string }, payload: string): Promise<string> {
		this.callCount++;
		return `${user.id}:${payload}`;
	}

	@RequireValidApiKey((_tag: string, userId: string) => userId)
	async runWithSelector(tag: string, userId: string): Promise<string> {
		this.callCount++;
		return `${tag}:${userId}`;
	}
}

describe("RequireValidApiKey decorator", () => {
	it("extracts userId from string, object.id, or custom selector and runs the method when valid", async () => {
		const validator = new FakeValidator();
		const service = new SampleService(validator);

		assert.equal(await service.runWithId("u1", "a"), "u1:a");
		assert.equal(await service.runWithUserObject({ id: "u2" }, "b"), "u2:b");
		assert.equal(await service.runWithSelector("tag", "u3"), "tag:u3");

		assert.deepEqual(validator.checkedUserIds, ["u1", "u2", "u3"]);
		assert.equal(service.callCount, 3);
	});

	it("blocks execution of the decorated method when validator rejects", async () => {
		const validator = new FakeValidator(new Error("KEY_INVALID"));
		const service = new SampleService(validator);

		await assert.rejects(() => service.runWithId("u1", "payload"), /KEY_INVALID/);
		assert.deepEqual(validator.checkedUserIds, ["u1"]);
		assert.equal(service.callCount, 0);
	});
});
