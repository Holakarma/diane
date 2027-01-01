import { LlmChatWithToolsOptions, LlmChatWithToolsResult } from "@/shared";

export interface GeminiConnectionConfig {
	apiKey: string;
	proxyUrl: string | null;
	proxyEnabled: boolean;
}

export abstract class GeminiLlmGateway {
	abstract ask(connection: GeminiConnectionConfig, question: string): Promise<string | null>;
	abstract chatWithTools(
		connection: GeminiConnectionConfig,
		options: LlmChatWithToolsOptions,
	): Promise<LlmChatWithToolsResult>;
}
