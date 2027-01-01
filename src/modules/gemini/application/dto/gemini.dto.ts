export type SetGeminiProxyEnabledResult =
	| { ok: true; proxyUrl: string | null; proxyEnabled: boolean }
	| { ok: false; reason: "NO_CONFIG" | "NO_PROXY_URL" };
