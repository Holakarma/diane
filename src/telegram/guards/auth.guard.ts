import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { TelegrafExecutionContext } from "nestjs-telegraf";
import { Context } from "telegraf";
import { UserService } from "@/user/user.service";

@Injectable()
export class AuthGuard implements CanActivate {
	constructor(private readonly userService: UserService) {}

	async canActivate(context: ExecutionContext): Promise<boolean> {
		const telegrafHost = TelegrafExecutionContext.create(context);
		const ctx = telegrafHost.getContext<Context>();

		const telegramId = ctx.from?.id.toString();
		if (!telegramId) return false;

		const existingUser = await this.userService.findByTelegramId(telegramId);
		if (!existingUser) {
			await ctx.reply("❌ Вы не зарегистрированы. Используйте /start для регистрации.");
			return false;
		}

		ctx.state.user = existingUser;
		return true;
	}
}
