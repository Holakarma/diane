export const sleep = (ms: number): Promise<void> =>
	new Promise((resolve) => {
		setTimeout(resolve, ms);
	});

export const withTimeout = async <T>(
	operation: Promise<T>,
	timeoutMs: number,
	timeoutMessage = `Operation timed out after ${timeoutMs}ms`,
): Promise<T> => {
	let timer: ReturnType<typeof setTimeout> | undefined;

	const timeoutPromise = new Promise<never>((_, reject) => {
		timer = setTimeout(() => {
			const error = new Error(timeoutMessage);
			error.name = "TimeoutError";
			reject(error);
		}, timeoutMs);
	});

	try {
		return await Promise.race([operation, timeoutPromise]);
	} finally {
		if (timer !== undefined) {
			clearTimeout(timer);
		}
	}
};
