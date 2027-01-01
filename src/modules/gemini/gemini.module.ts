import { Module } from "@nestjs/common";
import { LlmToolChatPort } from "@/shared";
import {
	AskGeminiUseCase,
	ChatWithToolsUseCase,
	ConnectGeminiUseCase,
	GetGeminiConfigUseCase,
	SetGeminiProxyEnabledUseCase,
	UpdateGeminiProxyUrlUseCase,
} from "./application";
import { GeminiConfigRepository, GeminiLlmGateway } from "./domain";
import { GeminiFacade } from "./gemini.facade";
import {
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
		AskGeminiUseCase,
		ChatWithToolsUseCase,
		{ provide: LlmToolChatPort, useClass: GeminiLlmToolChatAdapter },
		GeminiFacade,
	],
	exports: [GeminiFacade, LlmToolChatPort],
})
export class GeminiModule {}
