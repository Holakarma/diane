import { Injectable } from "@nestjs/common";
import { GeminiConfigRepository, GeminiLlmGateway } from "../../domain";
import { validateAndPersistGeminiConfig } from "../../helpers";
import { SetGeminiProxyEnabledResult } from "../dto";

@Injectable()
export class SetGeminiProxyEnabledUseCase {
	constructor(
		private readonly configRepository: GeminiConfigRepository,
		private readonly llmGateway: GeminiLlmGateway,
	) {}

	async execute(userId: string, enabled: boolean): Promise<SetGeminiProxyEnabledResult> {
		const existing = await this.configRepository.findByUserId(userId);
		if (!existing) {
			return { ok: false, reason: "NO_CONFIG" };
		}

		if (enabled && !existing.proxyUrl) {
			return { ok: false, reason: "NO_PROXY_URL" };
		}

		const updated = await this.configRepository.updateProxyEnabled(userId, enabled);
		const { config, validation } = await validateAndPersistGeminiConfig(
			this.configRepository,
			this.llmGateway,
			updated,
		);

		return {
			ok: true,
			config,
			proxyUrl: config.proxyUrl,
			proxyEnabled: config.proxyEnabled,
			validation,
		};
	}
}
