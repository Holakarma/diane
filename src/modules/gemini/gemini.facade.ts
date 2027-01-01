import { Injectable } from "@nestjs/common";
import { LlmChatWithToolsOptions, LlmChatWithToolsResult } from "@/shared";
import {
	AskGeminiUseCase,
	ChatWithToolsUseCase,
	ConnectGeminiUseCase,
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
		private readonly askGeminiUseCase: AskGeminiUseCase,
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

	ask(userId: string, question: string): Promise<string | null> {
		return this.askGeminiUseCase.execute(userId, question);
	}

	chatWithTools(
		userId: string,
		options: LlmChatWithToolsOptions,
	): Promise<LlmChatWithToolsResult | null> {
		return this.chatWithToolsUseCase.execute(userId, options);
	}
}
