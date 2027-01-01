import { Injectable } from "@nestjs/common";
import { GeminiConfigRepository } from "../../domain";
import { SetGeminiProxyEnabledResult } from "../dto";

@Injectable()
export class SetGeminiProxyEnabledUseCase {
	constructor(private readonly configRepository: GeminiConfigRepository) {}

	async execute(userId: string, enabled: boolean): Promise<SetGeminiProxyEnabledResult> {
		const existing = await this.configRepository.findByUserId(userId);
		if (!existing) {
			return { ok: false, reason: "NO_CONFIG" };
		}

		if (enabled && !existing.proxyUrl) {
			return { ok: false, reason: "NO_PROXY_URL" };
		}

		const updated = await this.configRepository.updateProxyEnabled(userId, enabled);
		return { ok: true, proxyUrl: updated.proxyUrl, proxyEnabled: updated.proxyEnabled };
	}
}
