import { DomainError } from "@/shared";

export class GeminiLocationUnsupportedError extends DomainError {
	readonly code = "GEMINI_LOCATION_UNSUPPORTED";

	constructor(message = "User location is not supported for the Gemini API use.") {
		super(message);
	}
}
