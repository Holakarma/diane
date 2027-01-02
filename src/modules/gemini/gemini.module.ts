import { Module } from "@nestjs/common";
import { LlmTextGenerationPort, LlmToolChatPort } from "@/shared";
import {
	ChatWithToolsUseCase,
	ConnectGeminiUseCase,
	GenerateTextUseCase,
	GetGeminiConfigUseCase,
	SetGeminiProxyEnabledUseCase,
	UpdateGeminiProxyUrlUseCase,
} from "./application";
import { GeminiConfigRepository, GeminiLlmGateway } from "./domain";
import { GeminiFacade } from "./gemini.facade";
import {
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
		GenerateTextUseCase,
		ChatWithToolsUseCase,
		{ provide: LlmTextGenerationPort, useClass: GeminiLlmTextGenerationAdapter },
		{ provide: LlmToolChatPort, useClass: GeminiLlmToolChatAdapter },
		GeminiFacade,
	],
	exports: [GeminiFacade, LlmTextGenerationPort, LlmToolChatPort],
})
export class GeminiModule {}
