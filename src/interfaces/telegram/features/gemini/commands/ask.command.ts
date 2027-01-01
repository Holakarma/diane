import { Logger } from "@nestjs/common";
import { Command, Ctx, Update } from "nestjs-telegraf";
import { GeminiFacade, GeminiLocationUnsupportedError } from "@/modules/gemini";
import { UserEntity } from "@/modules/user";
import {
	Auth,
	CurrentUser,
	formatGeminiLocationError,
	getCommandArgs,
	TextMessageContext,
} from "../../../shared";

@Update()
export class AskCommand {
	private readonly logger = new Logger(AskCommand.name);

	constructor(private readonly geminiFacade: GeminiFacade) {}

	@Auth()
	@Command("ask")
	async askCommand(
		@Ctx() ctx: TextMessageContext,
		@CurrentUser() user: UserEntity,
	): Promise<void> {
		const config = await this.geminiFacade.findByUserId(user.id);

		if (!config) {
			await ctx.reply(
				"⚠️ Сначала подключите Gemini API:\n/gemini_connect <api_key> [proxy_url]",
			);
			return;
		}

		const question = getCommandArgs(ctx.message.text).join(" ");

		if (!question) {
			await ctx.reply("Укажите вопрос:\n/ask <вопрос>");
			return;
		}

		try {
			const reply = await this.geminiFacade.ask(user.id, question);
			await ctx.reply(reply || "❌ Gemini вернул пустой ответ.");
		} catch (error) {
			const reason = error instanceof Error ? error.message : String(error);
			this.logger.error(`Failed to answer /ask for user ${user.id}: ${reason}`);

			if (error instanceof GeminiLocationUnsupportedError) {
				await ctx.reply(formatGeminiLocationError(config));
				return;
			}

			await ctx.reply("❌ Не удалось получить ответ от Gemini. Попробуйте позже.");
		}
	}
}
