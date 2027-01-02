export interface LlmTextGenerationOptions {
	input: string;
	systemInstruction?: string;
	maxOutputTokens?: number;
	responseSchema?: Record<string, unknown>;
}

export interface LlmTextGenerationResult {
	text: string;
}

export abstract class LlmTextGenerationPort {
	abstract generateText(
		userId: string,
		options: LlmTextGenerationOptions,
	): Promise<LlmTextGenerationResult | null>;
}
