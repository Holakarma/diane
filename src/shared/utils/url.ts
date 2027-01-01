export const normalizeHttpBaseUrl = (value: string | null | undefined): string | null => {
	const trimmed = value?.trim();
	if (!trimmed) {
		return null;
	}

	let parsed: URL;
	try {
		parsed = new URL(trimmed);
	} catch {
		return null;
	}

	if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
		return null;
	}

	if (!parsed.hostname || parsed.search || parsed.hash) {
		return null;
	}

	return parsed.toString().replace(/\/+$/, "");
};
