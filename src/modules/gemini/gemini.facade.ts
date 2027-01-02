import { Injectable } from "@nestjs/common";
import {
	LlmChatWithToolsOptions,
	LlmChatWithToolsResult,
	LlmTextGenerationOptions,
	LlmTextGenerationResult,
} from "@/shared";
import {
	ChatWithToolsUseCase,
	ConnectGeminiUseCase,
	GeminiConfigWithValidation,
	GenerateTextUseCase,
	GetGeminiConfigUseCase,
	SetGeminiProxyEnabledResult,
	SetGeminiProxyEnabledUseCase,
	UpdateGeminiProxyUrlUseCase,
	ValidateGeminiKeyUseCase,
} from "./application";
import { GeminiConfigEntity } from "./domain";

@Injectable()
export class GeminiFacade {
	constructor(
		private readonly getGeminiConfigUseCase: GetGeminiConfigUseCase,
		private readonly connectGeminiUseCase: ConnectGeminiUseCase,
		private readonly updateGeminiProxyUrlUseCase: UpdateGeminiProxyUrlUseCase,
		private readonly setGeminiProxyEnabledUseCase: SetGeminiProxyEnabledUseCase,
		private readonly validateGeminiKeyUseCase: ValidateGeminiKeyUseCase,
		private readonly generateTextUseCase: GenerateTextUseCase,
		private readonly chatWithToolsUseCase: ChatWithToolsUseCase,
	) {}

	findByUserId(userId: string): Promise<GeminiConfigEntity | null> {
		return this.getGeminiConfigUseCase.execute(userId);
	}

	connect(
		userId: string,
		apiKey: string,
		proxyUrl?: string | null,
	): Promise<GeminiConfigWithValidation> {
		return this.connectGeminiUseCase.execute(userId, apiKey, proxyUrl);
	}

	updateProxyUrl(
		userId: string,
		proxyUrl: string | null,
	): Promise<GeminiConfigWithValidation | null> {
		return this.updateGeminiProxyUrlUseCase.execute(userId, proxyUrl);
	}

	setProxyEnabled(userId: string, enabled: boolean): Promise<SetGeminiProxyEnabledResult> {
		return this.setGeminiProxyEnabledUseCase.execute(userId, enabled);
	}

	validateKey(userId: string): Promise<GeminiConfigWithValidation | null> {
		return this.validateGeminiKeyUseCase.execute(userId);
	}

	generateText(
		userId: string,
		options: LlmTextGenerationOptions,
	): Promise<LlmTextGenerationResult> {
		return this.generateTextUseCase.execute(userId, options);
	}

	chatWithTools(
		userId: string,
		options: LlmChatWithToolsOptions,
	): Promise<LlmChatWithToolsResult> {
		return this.chatWithToolsUseCase.execute(userId, options);
	}
}
