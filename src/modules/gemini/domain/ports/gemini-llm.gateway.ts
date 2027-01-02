import {
	LlmChatWithToolsOptions,
	LlmChatWithToolsResult,
	LlmTextGenerationOptions,
	LlmTextGenerationResult,
} from "@/shared";
import { GeminiKeyValidationResult } from "../entities";

export interface GeminiConnectionConfig {
	apiKey: string;
	proxyUrl: string | null;
	proxyEnabled: boolean;
}

export abstract class GeminiLlmGateway {
	abstract validateKey(connection: GeminiConnectionConfig): Promise<GeminiKeyValidationResult>;
	abstract generateText(
		connection: GeminiConnectionConfig,
		options: LlmTextGenerationOptions,
	): Promise<LlmTextGenerationResult>;
	abstract chatWithTools(
		connection: GeminiConnectionConfig,
		options: LlmChatWithToolsOptions,
	): Promise<LlmChatWithToolsResult>;
}
