import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GoogleGenAI } from "@google/genai";
import { normalizeHttpBaseUrl } from "@/common";
import { GeminiService } from "@/gemini/gemini.service";
import { isGeminiUnsupportedLocationError } from "@/gemini/utils";
import { PrismaService } from "@/prisma/prisma.service";
import { formatGeminiLocationError } from "@/telegram/helpers";

interface MockGeminiConfig {
	id: string;
	userId: string;
	apiKey: string;
	proxyUrl: string | null;
	proxyEnabled: boolean;
}

class TestableGeminiService extends GeminiService {
	public createClientForTest(
		apiKey: string,
		proxyUrl?: string | null,
		proxyEnabled = false,
	): GoogleGenAI {
		return this.createClient(apiKey, proxyUrl, proxyEnabled);
	}
}

const createService = (initialConfig: MockGeminiConfig | null) => {
	let stored = initialConfig ? { ...initialConfig } : null;

	const prismaMock = {
		geminiConfig: {
			findUnique: async () => (stored ? { ...stored } : null),
			update: async ({ data }: { data: Partial<MockGeminiConfig> }) => {
				if (!stored) {
					throw new Error("Record not found");
				}
				stored = { ...stored, ...data };
				return { ...stored };
			},
		},
	} as unknown as PrismaService;

	return {
		service: new TestableGeminiService(prismaMock),
		getStored: () => stored,
	};
};

describe("normalizeHttpBaseUrl", () => {
	it("normalizes valid https and http URLs and trims trailing slashes", () => {
		assert.equal(
			normalizeHttpBaseUrl("https://gemini-proxy.holakarmos.workers.dev/"),
			"https://gemini-proxy.holakarmos.workers.dev",
		);
		assert.equal(
			normalizeHttpBaseUrl("  https://example.com/proxy///  "),
			"https://example.com/proxy",
		);
		assert.equal(normalizeHttpBaseUrl("http://localhost:8787"), "http://localhost:8787");
	});

	it("rejects invalid URLs, unsupported protocols, query strings and fragments", () => {
		assert.equal(normalizeHttpBaseUrl(""), null);
		assert.equal(normalizeHttpBaseUrl(null), null);
		assert.equal(normalizeHttpBaseUrl("not-a-url"), null);
		assert.equal(normalizeHttpBaseUrl("ftp://example.com"), null);
		assert.equal(normalizeHttpBaseUrl("https://example.com?key=1"), null);
		assert.equal(normalizeHttpBaseUrl("https://example.com/#section"), null);
	});
});

describe("GeminiService manual proxy toggle", () => {
	it("does not use proxy when proxyEnabled is false even if proxyUrl is set", () => {
		const { service } = createService({
			id: "cfg-1",
			userId: "user-1",
			apiKey: "test-api-key",
			proxyUrl: "https://gemini-proxy.holakarmos.workers.dev",
			proxyEnabled: false,
		});

		assert.equal(
			service.resolveProxyBaseUrl("https://gemini-proxy.holakarmos.workers.dev/", false),
			undefined,
		);

		const client = service.createClientForTest(
			"test-api-key",
			"https://gemini-proxy.holakarmos.workers.dev/",
			false,
		);
		const httpOptions = (client as unknown as { httpOptions?: { baseUrl?: string } }).httpOptions;
		assert.equal(httpOptions?.baseUrl, undefined);
	});

	it("uses normalized proxyUrl as baseUrl when proxyEnabled is true", () => {
		const { service } = createService({
			id: "cfg-1",
			userId: "user-1",
			apiKey: "test-api-key",
			proxyUrl: "https://gemini-proxy.holakarmos.workers.dev/",
			proxyEnabled: true,
		});

		assert.equal(
			service.resolveProxyBaseUrl("https://gemini-proxy.holakarmos.workers.dev/", true),
			"https://gemini-proxy.holakarmos.workers.dev",
		);

		const client = service.createClientForTest(
			"test-api-key",
			"https://gemini-proxy.holakarmos.workers.dev/",
			true,
		);
		const httpOptions = (client as unknown as { httpOptions?: { baseUrl?: string } }).httpOptions;
		assert.equal(httpOptions?.baseUrl, "https://gemini-proxy.holakarmos.workers.dev");
	});

	it("requires proxyUrl before enabling and keeps proxyUrl when disabling", async () => {
		const { service, getStored } = createService({
			id: "cfg-1",
			userId: "user-1",
			apiKey: "test-api-key",
			proxyUrl: null,
			proxyEnabled: false,
		});

		const missingUrlResult = await service.setProxyEnabled("user-1", true);
		assert.deepEqual(missingUrlResult, { ok: false, reason: "NO_PROXY_URL" });

		await service.updateProxyUrl("user-1", "https://gemini-proxy.holakarmos.workers.dev");
		assert.equal(getStored()?.proxyEnabled, false);

		const enabledResult = await service.setProxyEnabled("user-1", true);
		assert.deepEqual(enabledResult, {
			ok: true,
			proxyUrl: "https://gemini-proxy.holakarmos.workers.dev",
			proxyEnabled: true,
		});

		const disabledResult = await service.setProxyEnabled("user-1", false);
		assert.deepEqual(disabledResult, {
			ok: true,
			proxyUrl: "https://gemini-proxy.holakarmos.workers.dev",
			proxyEnabled: false,
		});
		assert.equal(getStored()?.proxyUrl, "https://gemini-proxy.holakarmos.workers.dev");

		await service.setProxyEnabled("user-1", true);
		await service.updateProxyUrl("user-1", null);
		assert.equal(getStored()?.proxyUrl, null);
		assert.equal(getStored()?.proxyEnabled, false);
	});
});

describe("isGeminiUnsupportedLocationError", () => {
	it("detects unsupported location errors across error shapes", () => {
		assert.equal(
			isGeminiUnsupportedLocationError(
				new Error('{"error":{"code":400,"message":"User location is not supported for the API use."}}'),
			),
			true,
		);
		assert.equal(
			isGeminiUnsupportedLocationError({
				body: { error: { message: "User location is not supported for the API use." } },
			}),
			true,
		);
		assert.equal(isGeminiUnsupportedLocationError(new Error("API key not valid")), false);
		assert.equal(isGeminiUnsupportedLocationError(null), false);
	});
});

describe("formatGeminiLocationError", () => {
	it("returns tailored guidance depending on proxy state", () => {
		const noProxyMsg = formatGeminiLocationError({ proxyUrl: null, proxyEnabled: false });
		assert.match(noProxyMsg, /\/gemini_proxy https:\/\//);
		assert.match(noProxyMsg, /\/gemini_proxy on/);

		const disabledProxyMsg = formatGeminiLocationError({
			proxyUrl: "https://gemini-proxy.holakarmos.workers.dev",
			proxyEnabled: false,
		});
		assert.match(disabledProxyMsg, /выключен/);
		assert.match(disabledProxyMsg, /\/gemini_proxy on/);

		const enabledProxyMsg = formatGeminiLocationError({
			proxyUrl: "https://gemini-proxy.holakarmos.workers.dev",
			proxyEnabled: true,
		});
		assert.match(enabledProxyMsg, /даже через текущий прокси/);
	});
});
