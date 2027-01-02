import {
	LlmChatWithToolsOptions,
	LlmChatWithToolsResult,
	LlmTextGenerationOptions,
	LlmTextGenerationResult,
} from "@/shared";

export interface GeminiConnectionConfig {
	apiKey: string;
	proxyUrl: string | null;
	proxyEnabled: boolean;
}

export abstract class GeminiLlmGateway {
	abstract generateText(
		connection: GeminiConnectionConfig,
		options: LlmTextGenerationOptions,
	): Promise<LlmTextGenerationResult>;
	abstract chatWithTools(
		connection: GeminiConnectionConfig,
		options: LlmChatWithToolsOptions,
	): Promise<LlmChatWithToolsResult>;
}
