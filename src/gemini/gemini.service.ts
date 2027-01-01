import { GoogleGenAI } from "@google/genai";
import { Injectable, Logger } from "@nestjs/common";
import { normalizeHttpBaseUrl } from "@/common";
import { PrismaService } from "@/prisma/prisma.service";
import {
	DEFAULT_GEMINI_MODEL,
	DEFAULT_MAX_TOOL_ROUNDS,
	DEFAULT_TOOL_CHAT_MAX_TOKENS,
} from "./constants";
import {
	GeminiChatWithToolsOptions,
	GeminiChatWithToolsResult,
	GeminiToolCallRecord,
	InteractionFunctionCallStep,
	InteractionFunctionResultStep,
	SetGeminiProxyEnabledResult,
} from "./types";

@Injectable()
export class GeminiService {
	private readonly logger = new Logger(GeminiService.name);

	constructor(private readonly prisma: PrismaService) {}

	async findByUserId(userId: string) {
		return this.prisma.geminiConfig.findUnique({ where: { userId } });
	}

	async connect(userId: string, apiKey: string, proxyUrl?: string | null) {
		return this.prisma.geminiConfig.upsert({
			where: { userId },
			create: { userId, apiKey, ...(proxyUrl !== undefined ? { proxyUrl } : {}) },
			update: { apiKey, ...(proxyUrl !== undefined ? { proxyUrl } : {}) },
		});
	}

	async updateProxyUrl(userId: string, proxyUrl: string | null) {
		const existing = await this.findByUserId(userId);
		if (!existing) {
			return null;
		}

		return this.prisma.geminiConfig.update({
			where: { userId },
			data: { proxyUrl, ...(proxyUrl === null ? { proxyEnabled: false } : {}) },
		});
	}

	async setProxyEnabled(userId: string, enabled: boolean): Promise<SetGeminiProxyEnabledResult> {
		const existing = await this.findByUserId(userId);
		if (!existing) {
			return { ok: false, reason: "NO_CONFIG" };
		}

		if (enabled && !existing.proxyUrl) {
			return { ok: false, reason: "NO_PROXY_URL" };
		}

		const updated = await this.prisma.geminiConfig.update({
			where: { userId },
			data: { proxyEnabled: enabled },
		});

		return { ok: true, proxyUrl: updated.proxyUrl, proxyEnabled: updated.proxyEnabled };
	}

	resolveProxyBaseUrl(proxyUrl?: string | null, proxyEnabled = false): string | undefined {
		if (!proxyEnabled) {
			return undefined;
		}

		return normalizeHttpBaseUrl(proxyUrl) ?? undefined;
	}

	async ask(userId: string, question: string) {
		const config = await this.findByUserId(userId);

		if (!config?.apiKey) return null;

		const gemini = this.createClient(config.apiKey, config.proxyUrl, config.proxyEnabled);

		const response = await gemini.interactions.create({
			model: DEFAULT_GEMINI_MODEL,
			input: question,
			generation_config: { thinking_level: "minimal", max_output_tokens: 200 },
		});

		return response.output_text;
	}

	async chatWithTools(
		userId: string,
		options: GeminiChatWithToolsOptions,
	): Promise<GeminiChatWithToolsResult | null> {
		const config = await this.findByUserId(userId);
		if (!config?.apiKey) {
			return null;
		}

		const gemini = this.createClient(config.apiKey, config.proxyUrl, config.proxyEnabled);
		const maxRounds = options.maxToolRounds ?? DEFAULT_MAX_TOOL_ROUNDS;
		const maxOutputTokens = options.maxOutputTokens ?? DEFAULT_TOOL_CHAT_MAX_TOKENS;
		const toolCalls: GeminiToolCallRecord[] = [];

		let interaction = await gemini.interactions.create({
			model: DEFAULT_GEMINI_MODEL,
			system_instruction: options.systemInstruction,
			input: options.input,
			tools: options.tools,
			generation_config: { thinking_level: "minimal", max_output_tokens: maxOutputTokens },
		});

		for (let round = 0; round < maxRounds; round++) {
			const calls = this.extractFunctionCalls(interaction.steps);
			if (calls.length === 0) {
				break;
			}

			const functionResults = await this.executeFunctionCalls(
				calls,
				options.executeTool,
				toolCalls,
			);

			interaction = await gemini.interactions.create({
				model: DEFAULT_GEMINI_MODEL,
				previous_interaction_id: interaction.id,
				input: functionResults,
				tools: options.tools,
				generation_config: {
					thinking_level: "minimal",
					max_output_tokens: maxOutputTokens,
				},
			});
		}

		return { text: interaction.output_text?.trim() ?? "", toolCalls };
	}

	protected createClient(
		apiKey: string,
		proxyUrl?: string | null,
		proxyEnabled = false,
	): GoogleGenAI {
		const baseUrl = this.resolveProxyBaseUrl(proxyUrl, proxyEnabled);
		return new GoogleGenAI({ apiKey, ...(baseUrl ? { httpOptions: { baseUrl } } : {}) });
	}

	private extractFunctionCalls(steps: unknown): InteractionFunctionCallStep[] {
		if (!Array.isArray(steps)) {
			return [];
		}

		return steps.filter((step): step is InteractionFunctionCallStep => {
			if (!step || typeof step !== "object") {
				return false;
			}
			const candidate = step as Partial<InteractionFunctionCallStep>;
			return (
				candidate.type === "function_call" &&
				typeof candidate.id === "string" &&
				typeof candidate.name === "string"
			);
		});
	}

	private async executeFunctionCalls(
		calls: InteractionFunctionCallStep[],
		executeTool: GeminiChatWithToolsOptions["executeTool"],
		toolCalls: GeminiToolCallRecord[],
	): Promise<InteractionFunctionResultStep[]> {
		const results: InteractionFunctionResultStep[] = [];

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
