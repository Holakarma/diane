import { Ctx, Start, Update } from "nestjs-telegraf";
import { Context } from "telegraf";
import { UserFacade } from "@/modules/user";
import { formatBotCommandsHelp } from "../../../shared";

@Update()
export class StartCommand {
	constructor(private readonly userFacade: UserFacade) {}

	@Start()
	async handle(@Ctx() ctx: Context): Promise<void> {
		const telegramId = ctx.from?.id.toString();
		if (!telegramId) {
			return;
		}

		const commandsHelp = formatBotCommandsHelp();
		const existingUser = await this.userFacade.findByTelegramId(telegramId);
		if (existingUser) {
			await ctx.reply(`✅ Вы уже зарегистрированы!\n\n${commandsHelp}`);
			return;
		}

		const username = ctx.from?.username || ctx.from?.first_name || `user_${telegramId}`;
		await this.userFacade.create({ username, telegramId });
		await ctx.reply(`👋 Добро пожаловать! Вы зарегистрированы.\n\n${commandsHelp}`);
	}
}
