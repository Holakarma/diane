import { CHAT_INTENTS, ChatIntent } from "../constants";

const VALID_INTENTS: ReadonlySet<string> = new Set<string>(Object.values(CHAT_INTENTS));

const normalizeIntentValue = (value: unknown): ChatIntent | null => {
	if (typeof value !== "string") {
		return null;
	}
	const normalized = value.trim().toLowerCase();
	return VALID_INTENTS.has(normalized) ? (normalized as ChatIntent) : null;
};

const stripCodeFences = (value: string): string =>
	value
		.replace(/^```(?:json)?\s*/i, "")
		.replace(/\s*```$/, "")
		.trim();

const tryParseJsonIntent = (candidate: string): ChatIntent | null => {
	try {
		const parsed: unknown = JSON.parse(candidate);
		if (typeof parsed === "string") {
			return normalizeIntentValue(parsed);
		}
		if (parsed && typeof parsed === "object" && "intent" in parsed) {
			return normalizeIntentValue((parsed as { intent: unknown }).intent);
		}
	} catch {
		return null;
	}
	return null;
};

export const parseChatIntent = (rawOutput: string | null | undefined): ChatIntent | null => {
	if (!rawOutput) {
		return null;
	}

	const unfenced = stripCodeFences(rawOutput.trim());
	if (!unfenced) {
		return null;
	}

	const direct = tryParseJsonIntent(unfenced);
	if (direct) {
		return direct;
	}

	const jsonMatch = unfenced.match(/\{[^{}]*\}/);
	if (jsonMatch) {
		const fromEmbedded = tryParseJsonIntent(jsonMatch[0]);
		if (fromEmbedded) {
			return fromEmbedded;
		}
	}

	const stripped = unfenced.replace(/^["'`\s]+|["'`.\s!?]+$/g, "");
	return normalizeIntentValue(stripped);
};
