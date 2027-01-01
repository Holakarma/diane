export interface LlmFunctionTool {
	type: "function";
	name: string;
	description: string;
	parameters: Record<string, unknown>;
}

export interface LlmToolExecutionResult {
	result: Record<string, unknown> | string;
	isError?: boolean;
}

export type LlmToolExecutor = (
	name: string,
	args: Record<string, unknown>,
) => Promise<LlmToolExecutionResult>;

export interface LlmToolCallRecord {
	name: string;
	args: Record<string, unknown>;
	isError: boolean;
}

export interface LlmChatWithToolsOptions {
	input: string;
	systemInstruction: string;
	tools: LlmFunctionTool[];
	executeTool: LlmToolExecutor;
	maxToolRounds?: number;
	maxOutputTokens?: number;
}

export interface LlmChatWithToolsResult {
	text: string;
	toolCalls: LlmToolCallRecord[];
}

export abstract class LlmToolChatPort {
	abstract chatWithTools(
		userId: string,
		options: LlmChatWithToolsOptions,
	): Promise<LlmChatWithToolsResult | null>;
}
