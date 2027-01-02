export type GeminiKeyStatus = "UNCHECKED" | "VALID" | "INVALID" | "LOCATION_UNSUPPORTED" | "ERROR";

export type GeminiCheckedKeyStatus = Exclude<GeminiKeyStatus, "UNCHECKED">;

export interface GeminiConfigEntity {
	id: string;
	userId: string;
	apiKey: string;
	proxyUrl: string | null;
	proxyEnabled: boolean;
	validationStatus: GeminiKeyStatus;
	validationError: string | null;
	validatedAt: Date | null;
}

export interface GeminiKeyValidationResult {
	status: GeminiCheckedKeyStatus;
	model: string;
	error: string | null;
	checkedAt: Date;
}

export interface GeminiValidationRecord {
	status: GeminiKeyStatus;
	error: string | null;
	validatedAt: Date;
}
