import { Module } from "@nestjs/common";
import { LlmApiKeyValidatorPort, LlmTextGenerationPort, LlmToolChatPort } from "@/shared";
import {
	ChatWithToolsUseCase,
	ConnectGeminiUseCase,
	EnsureValidGeminiKeyUseCase,
	GenerateTextUseCase,
	GetGeminiConfigUseCase,
	SetGeminiProxyEnabledUseCase,
	UpdateGeminiProxyUrlUseCase,
	ValidateGeminiKeyUseCase,
} from "./application";
import { GeminiConfigRepository, GeminiLlmGateway } from "./domain";
import { GeminiFacade } from "./gemini.facade";
import {
	GeminiApiKeyValidatorAdapter,
	GeminiLlmTextGenerationAdapter,
	GeminiLlmToolChatAdapter,
	GoogleGenAiGateway,
	PrismaGeminiConfigRepository,
} from "./infrastructure";

@Module({
	providers: [
		{ provide: GeminiConfigRepository, useClass: PrismaGeminiConfigRepository },
		{ provide: GeminiLlmGateway, useClass: GoogleGenAiGateway },
		GetGeminiConfigUseCase,
		ConnectGeminiUseCase,
		UpdateGeminiProxyUrlUseCase,
		SetGeminiProxyEnabledUseCase,
		ValidateGeminiKeyUseCase,
		EnsureValidGeminiKeyUseCase,
		{ provide: LlmApiKeyValidatorPort, useClass: GeminiApiKeyValidatorAdapter },
		GenerateTextUseCase,
		ChatWithToolsUseCase,
		{ provide: LlmTextGenerationPort, useClass: GeminiLlmTextGenerationAdapter },
		{ provide: LlmToolChatPort, useClass: GeminiLlmToolChatAdapter },
		GeminiFacade,
	],
	exports: [GeminiFacade, LlmApiKeyValidatorPort, LlmTextGenerationPort, LlmToolChatPort],
})
export class GeminiModule {}
