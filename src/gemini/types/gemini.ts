export interface InteractionFunctionCallStep {
	type: "function_call";
	id: string;
	name: string;
	arguments: Record<string, unknown>;
}

export interface InteractionFunctionResultStep {
	type: "function_result";
	call_id: string;
	name: string;
	result: string;
	is_error?: boolean;
}

export interface GeminiFunctionTool {
	type: "function";
	name: string;
	description: string;
	parameters: Record<string, unknown>;
}

export interface GeminiToolExecutionResult {
	result: Record<string, unknown> | string;
	isError?: boolean;
}

export type GeminiToolExecutor = (
	name: string,
	args: Record<string, unknown>,
) => Promise<GeminiToolExecutionResult>;

export interface GeminiToolCallRecord {
	name: string;
	args: Record<string, unknown>;
	isError: boolean;
}

export interface GeminiChatWithToolsOptions {
	input: string;
	systemInstruction: string;
	tools: GeminiFunctionTool[];
	executeTool: GeminiToolExecutor;
	maxToolRounds?: number;
	maxOutputTokens?: number;
}

export type SetGeminiProxyEnabledResult =
	| { ok: true; proxyUrl: string | null; proxyEnabled: boolean }
	| { ok: false; reason: "NO_CONFIG" | "NO_PROXY_URL" };

export interface GeminiChatWithToolsResult {
	text: string;
	toolCalls: GeminiToolCallRecord[];
}
