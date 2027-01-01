import { Logger } from "@nestjs/common";
import { Command, Ctx, Update } from "nestjs-telegraf";
import { getCommandArgs } from "@/common";
import { GeminiService } from "@/gemini/gemini.service";
import { isGeminiUnsupportedLocationError } from "@/gemini/utils";
import { User } from "../../../generated/prisma/client";
import { Auth, CurrentUser } from "../decorators";
import { formatGeminiLocationError } from "../helpers";
import { TextMessageContext } from "../types";

@Update()
export class AskCommand {
	private readonly logger = new Logger(AskCommand.name);

	constructor(private readonly geminiService: GeminiService) {}

	@Auth()
	@Command("ask")
	async askCommand(@Ctx() ctx: TextMessageContext, @CurrentUser() user: User) {
		const config = await this.geminiService.findByUserId(user.id);

		if (!config) {
			await ctx.reply("Сначала привяжи gemini: /gemini_connect *api key*");
			return;
		}

		const question = getCommandArgs(ctx.message.text).join(" ");

		if (!question) {
			await ctx.reply("/ask *вопрос*");
			return;
		}

		try {
			const reply = await this.geminiService.ask(user.id, question);
			await ctx.reply(reply || "Ошибка");
		} catch (error) {
			const reason = error instanceof Error ? error.message : String(error);
			this.logger.error(`Failed to answer /ask for user ${user.id}: ${reason}`);

			if (isGeminiUnsupportedLocationError(error)) {
				await ctx.reply(formatGeminiLocationError(config));
				return;
			}

			await ctx.reply("❌ Не удалось получить ответ от Gemini. Попробуйте позже.");
		}
	}
}
