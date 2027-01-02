import { GoogleGenAI, Interactions } from "@google/genai";
import { Injectable, Logger } from "@nestjs/common";
import {
	LlmChatWithToolsOptions,
	LlmChatWithToolsResult,
	LlmTextGenerationOptions,
	LlmTextGenerationResult,
	LlmToolCallRecord,
	LlmToolExecutor,
	withTimeout,
} from "@/shared";
import {
	DEFAULT_GEMINI_MODEL,
	DEFAULT_MAX_TOOL_ROUNDS,
	DEFAULT_TEXT_GENERATION_MAX_TOKENS,
	DEFAULT_TOOL_CHAT_MAX_TOKENS,
	GEMINI_KEY_CHECK_TIMEOUT_MS,
} from "../../constants";
import {
	GeminiConnectionConfig,
	GeminiInvalidApiKeyError,
	GeminiKeyValidationResult,
	GeminiLlmGateway,
	GeminiLocationUnsupportedError,
} from "../../domain";
import { classifyGeminiApiError, extractFunctionCalls, resolveProxyBaseUrl } from "../../utils";

@Injectable()
export class GoogleGenAiGateway extends GeminiLlmGateway {
	private readonly logger = new Logger(GoogleGenAiGateway.name);

	async validateKey(connection: GeminiConnectionConfig): Promise<GeminiKeyValidationResult> {
		const trimmedKey = connection.apiKey.trim();
		if (!trimmedKey || /\s/.test(trimmedKey) || /[^\x21-\x7E]/.test(trimmedKey)) {
			return {
				status: "INVALID",
				model: DEFAULT_GEMINI_MODEL,
				error: "Некорректный формат API-ключа.",
				checkedAt: new Date(),
			};
		}

		const gemini = this.createClient({ ...connection, apiKey: trimmedKey });
		try {
			await withTimeout(
				gemini.models.get({
					model: DEFAULT_GEMINI_MODEL,
					config: { abortSignal: AbortSignal.timeout(GEMINI_KEY_CHECK_TIMEOUT_MS) },
				}),
				GEMINI_KEY_CHECK_TIMEOUT_MS,
				`Gemini key check timed out after ${GEMINI_KEY_CHECK_TIMEOUT_MS}ms`,
			);
			return {
				status: "VALID",
				model: DEFAULT_GEMINI_MODEL,
				error: null,
				checkedAt: new Date(),
			};
		} catch (error) {
			const classified = classifyGeminiApiError(error);
			const status =
				classified.kind === "LOCATION_UNSUPPORTED"
					? "LOCATION_UNSUPPORTED"
					: classified.kind === "INVALID_API_KEY"
						? "INVALID"
						: "ERROR";
			return {
				status,
				model: DEFAULT_GEMINI_MODEL,
				error: classified.reason,
				checkedAt: new Date(),
			};
		}
	}

	async generateText(
		connection: GeminiConnectionConfig,
		options: LlmTextGenerationOptions,
	): Promise<LlmTextGenerationResult> {
		const gemini = this.createClient(connection);
		const maxOutputTokens = options.maxOutputTokens ?? DEFAULT_TEXT_GENERATION_MAX_TOKENS;
		const response = await this.callSdk(() =>
			gemini.interactions.create({
				model: DEFAULT_GEMINI_MODEL,
				...(options.systemInstruction
					? { system_instruction: options.systemInstruction }
					: {}),
				input: options.input,
				...(options.responseSchema
					? {
							response_format: {
								type: "text" as const,
								mime_type: "application/json" as const,
								schema: options.responseSchema,
							},
						}
					: {}),
				generation_config: {
					thinking_level: "minimal",
					max_output_tokens: maxOutputTokens,
				},
			}),
		);

		return { text: response.output_text?.trim() ?? "" };
	}

	async chatWithTools(
		connection: GeminiConnectionConfig,
		options: LlmChatWithToolsOptions,
	): Promise<LlmChatWithToolsResult> {
		const gemini = this.createClient(connection);
		const maxRounds = options.maxToolRounds ?? DEFAULT_MAX_TOOL_ROUNDS;
		const maxOutputTokens = options.maxOutputTokens ?? DEFAULT_TOOL_CHAT_MAX_TOKENS;
		const toolCalls: LlmToolCallRecord[] = [];
		const tools: Interactions.Function[] = options.tools;

		let interaction = await this.callSdk(() =>
			gemini.interactions.create({
				model: DEFAULT_GEMINI_MODEL,
				system_instruction: options.systemInstruction,
				input: options.input,
				tools,
				generation_config: {
					thinking_level: "minimal",
					max_output_tokens: maxOutputTokens,
				},
			}),
		);

		for (let round = 0; round < maxRounds; round++) {
			const calls = extractFunctionCalls(interaction.steps);
			if (calls.length === 0) {
				break;
			}

			const functionResults = await this.executeFunctionCalls(
				calls,
				options.executeTool,
				toolCalls,
			);

			interaction = await this.callSdk(() =>
				gemini.interactions.create({
					model: DEFAULT_GEMINI_MODEL,
					previous_interaction_id: interaction.id,
					input: functionResults,
					tools,
					generation_config: {
						thinking_level: "minimal",
						max_output_tokens: maxOutputTokens,
					},
				}),
			);
		}

		return { text: interaction.output_text?.trim() ?? "", toolCalls };
	}

	private createClient(connection: GeminiConnectionConfig): GoogleGenAI {
		const baseUrl = resolveProxyBaseUrl(connection.proxyUrl, connection.proxyEnabled);
		return new GoogleGenAI({
			apiKey: connection.apiKey,
			...(baseUrl ? { httpOptions: { baseUrl } } : {}),
		});
	}

	private async callSdk<T>(operation: () => Promise<T>): Promise<T> {
		try {
			return await operation();
		} catch (error) {
			const classified = classifyGeminiApiError(error);
			if (classified.kind === "LOCATION_UNSUPPORTED") {
				throw new GeminiLocationUnsupportedError();
			}
			if (classified.kind === "INVALID_API_KEY") {
				throw new GeminiInvalidApiKeyError(classified.reason);
			}
			throw error;
		}
	}

	private async executeFunctionCalls(
		calls: Interactions.FunctionCallStep[],
		executeTool: LlmToolExecutor,
		toolCalls: LlmToolCallRecord[],
	): Promise<Interactions.FunctionResultStep[]> {
		const results: Interactions.FunctionResultStep[] = [];

		for (const call of calls) {
			const args = call.arguments && typeof call.arguments === "object" ? call.arguments : {};
			try {
				const execution = await executeTool(call.name, args);
				const isError = Boolean(execution.isError);
				toolCalls.push({ name: call.name, args, isError });
				results.push({
					type: "function_result",
					call_id: call.id,
					name: call.name,
					result:
						typeof execution.result === "string"
							? execution.result
							: JSON.stringify(execution.result),
					is_error: isError || undefined,
				});
			} catch (error) {
				const message = error instanceof Error ? error.message : "Tool execution failed";
				this.logger.warn(`Tool "${call.name}" failed: ${message}`);
				toolCalls.push({ name: call.name, args, isError: true });
				results.push({
					type: "function_result",
					call_id: call.id,
					name: call.name,
					result: JSON.stringify({ error: message }),
					is_error: true,
				});
			}
		}

		return results;
	}
}
