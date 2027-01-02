import { Command, Ctx, Update } from "nestjs-telegraf";
import { GeminiFacade } from "@/modules/gemini";
import { UserEntity } from "@/modules/user";
import {
	Auth,
	CurrentUser,
	formatGeminiMissingApiKeyError,
	formatGeminiValidationOutcome,
	TextMessageContext,
} from "../../../shared";

@Update()
export class GeminiCheckCommand {
	constructor(private readonly geminiFacade: GeminiFacade) {}

	@Auth()
	@Command("gemini_check")
	async handle(@Ctx() ctx: TextMessageContext, @CurrentUser() user: UserEntity): Promise<void> {
		try {
			await ctx.sendChatAction("typing");
		} catch {
			// Ignore chat action failures.
		}

		const result = await this.geminiFacade.validateKey(user.id);
		if (!result) {
			await ctx.reply(formatGeminiMissingApiKeyError());
			return;
		}

		await ctx.reply(formatGeminiValidationOutcome(result.config, result.validation));
	}
}
