import { Interactions } from "@google/genai";

export const extractFunctionCalls = (
	steps?: Interactions.Step[],
): Interactions.FunctionCallStep[] => {
	if (!steps) {
		return [];
	}

	return steps.filter(
		(step): step is Interactions.FunctionCallStep => step.type === "function_call",
	);
};
