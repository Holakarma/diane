import { DomainError } from "@/shared";

export class GeminiApiKeyMissingError extends DomainError {
	readonly code = "GEMINI_API_KEY_MISSING";

	constructor(message = "Gemini API key is not configured for this user.") {
		super(message);
	}
}
