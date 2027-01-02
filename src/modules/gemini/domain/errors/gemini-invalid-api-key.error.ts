import { DomainError } from "@/shared";

export class GeminiInvalidApiKeyError extends DomainError {
	readonly code = "GEMINI_INVALID_API_KEY";

	constructor(message = "Gemini API key is invalid or revoked.") {
		super(message);
	}
}
