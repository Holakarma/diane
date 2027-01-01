import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import { TelegrafExecutionContext } from "nestjs-telegraf";

export const CurrentUser = createParamDecorator((_: unknown, context: ExecutionContext) => {
	const ctx = TelegrafExecutionContext.create(context).getContext();
	return ctx.state?.user;
});
