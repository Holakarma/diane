import { normalizeHttpBaseUrl } from "@/shared";

export const resolveProxyBaseUrl = (
	proxyUrl?: string | null,
	proxyEnabled = false,
): string | undefined => {
	if (!proxyEnabled) {
		return undefined;
	}

	return normalizeHttpBaseUrl(proxyUrl) ?? undefined;
};
