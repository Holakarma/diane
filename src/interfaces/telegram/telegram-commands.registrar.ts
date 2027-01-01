import { Injectable, Logger, OnApplicationBootstrap } from "@nestjs/common";
import { InjectBot } from "nestjs-telegraf";
import { Context, Telegraf } from "telegraf";
import { TELEGRAM_BOT_COMMANDS } from "./shared";

@Injectable()
export class TelegramCommandsRegistrar implements OnApplicationBootstrap {
	private readonly logger = new Logger(TelegramCommandsRegistrar.name);

	constructor(@InjectBot() private readonly bot: Telegraf<Context>) {}

	async onApplicationBootstrap(): Promise<void> {
		const commands = TELEGRAM_BOT_COMMANDS.map(({ command, menuDescription }) => ({
			command,
			description: menuDescription,
		}));

		try {
			await this.bot.telegram.setMyCommands(commands);
			this.logger.log(`Registered ${commands.length} Telegram bot commands.`);
		} catch (error) {
			const reason = error instanceof Error ? error.message : String(error);
			this.logger.warn(`Failed to register Telegram bot commands: ${reason}`);
		}
	}
}
