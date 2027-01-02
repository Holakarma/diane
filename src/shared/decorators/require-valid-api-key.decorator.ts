import { HasLlmApiKeyValidator } from "../ports";

const extractDefaultUserId = (firstArg: unknown, propertyKey: string | symbol): string => {
	if (typeof firstArg === "string" && firstArg.trim()) {
		return firstArg;
	}

	if (firstArg && typeof firstArg === "object" && "id" in firstArg) {
		const id = (firstArg as { id: unknown }).id;
		if (typeof id === "string" && id.trim()) {
			return id;
		}
	}

	throw new Error(
		`@RequireValidApiKey() on "${String(propertyKey)}" could not extract userId from first argument; pass a userId selector.`,
	);
};

export function RequireValidApiKey<SelectorArgs extends unknown[] = []>(
	resolveUserId?: (...args: SelectorArgs) => string,
) {
	return <
		This extends HasLlmApiKeyValidator,
		MethodArgs extends [...SelectorArgs, ...unknown[]],
		Result,
	>(
		_target: This,
		propertyKey: string | symbol,
		descriptor: TypedPropertyDescriptor<(this: This, ...args: MethodArgs) => Promise<Result>>,
	): TypedPropertyDescriptor<(this: This, ...args: MethodArgs) => Promise<Result>> => {
		const original = descriptor.value;
		if (!original) {
			return descriptor;
		}

		descriptor.value = async function (this: This, ...args: MethodArgs): Promise<Result> {
			const userId = resolveUserId
				? resolveUserId(...(args as unknown as SelectorArgs))
				: extractDefaultUserId(args[0], propertyKey);
			await this.apiKeyValidator.ensureValidKey(userId);
			return original.apply(this, args);
		};

		return descriptor;
	};
}
