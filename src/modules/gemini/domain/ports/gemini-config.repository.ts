import { GeminiConfigEntity, GeminiValidationRecord } from "../entities";

export abstract class GeminiConfigRepository {
	abstract findByUserId(userId: string): Promise<GeminiConfigEntity | null>;
	abstract upsert(
		userId: string,
		apiKey: string,
		proxyUrl?: string | null,
		validation?: GeminiValidationRecord,
	): Promise<GeminiConfigEntity>;
	abstract updateProxyUrl(userId: string, proxyUrl: string | null): Promise<GeminiConfigEntity>;
	abstract updateProxyEnabled(userId: string, enabled: boolean): Promise<GeminiConfigEntity>;
	abstract updateValidationStatus(
		userId: string,
		validation: GeminiValidationRecord,
	): Promise<GeminiConfigEntity>;
}
