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
	GenerateTextUseCase,
	GetGeminiConfigUseCase,
	SetGeminiProxyEnabledResult,
	SetGeminiProxyEnabledUseCase,
	UpdateGeminiProxyUrlUseCase,
} from "./application";
import { GeminiConfigEntity } from "./domain";

@Injectable()
export class GeminiFacade {
	constructor(
		private readonly getGeminiConfigUseCase: GetGeminiConfigUseCase,
		private readonly connectGeminiUseCase: ConnectGeminiUseCase,
		private readonly updateGeminiProxyUrlUseCase: UpdateGeminiProxyUrlUseCase,
		private readonly setGeminiProxyEnabledUseCase: SetGeminiProxyEnabledUseCase,
		private readonly generateTextUseCase: GenerateTextUseCase,
		private readonly chatWithToolsUseCase: ChatWithToolsUseCase,
	) {}

	findByUserId(userId: string): Promise<GeminiConfigEntity | null> {
		return this.getGeminiConfigUseCase.execute(userId);
	}

	connect(userId: string, apiKey: string, proxyUrl?: string | null): Promise<GeminiConfigEntity> {
		return this.connectGeminiUseCase.execute(userId, apiKey, proxyUrl);
	}

	updateProxyUrl(userId: string, proxyUrl: string | null): Promise<GeminiConfigEntity | null> {
		return this.updateGeminiProxyUrlUseCase.execute(userId, proxyUrl);
	}

	setProxyEnabled(userId: string, enabled: boolean): Promise<SetGeminiProxyEnabledResult> {
		return this.setGeminiProxyEnabledUseCase.execute(userId, enabled);
	}

	generateText(
		userId: string,
		options: LlmTextGenerationOptions,
	): Promise<LlmTextGenerationResult | null> {
		return this.generateTextUseCase.execute(userId, options);
	}

	chatWithTools(
		userId: string,
		options: LlmChatWithToolsOptions,
	): Promise<LlmChatWithToolsResult | null> {
		return this.chatWithToolsUseCase.execute(userId, options);
	}
}
