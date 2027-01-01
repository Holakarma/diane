export interface ClassifiedTelegramDeliveryError {
	reason: string;
	retryable: boolean;
	retryAfterMs?: number;
}
