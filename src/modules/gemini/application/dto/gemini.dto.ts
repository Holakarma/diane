import { GeminiConfigEntity, GeminiKeyValidationResult } from "../../domain";

export interface GeminiConfigWithValidation {
	config: GeminiConfigEntity;
	validation: GeminiKeyValidationResult;
}

export type SetGeminiProxyEnabledResult =
	| {
			ok: true;
			config: GeminiConfigEntity;
			proxyUrl: string | null;
			proxyEnabled: boolean;
			validation: GeminiKeyValidationResult;
	  }
	| { ok: false; reason: "NO_CONFIG" | "NO_PROXY_URL" };
