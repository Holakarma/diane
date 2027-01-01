export interface GeminiConfigEntity {
	id: string;
	userId: string;
	apiKey: string;
	proxyUrl: string | null;
	proxyEnabled: boolean;
}
