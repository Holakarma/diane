import { Command, Ctx, Update } from "nestjs-telegraf";
import { getCommandArgs, isValidTimeZone, normalizeTimeZone } from "@/common";
import { UserService } from "@/user/user.service";
import { User } from "../../../generated/prisma/client";
import { Auth, CurrentUser } from "../decorators";
import { TextMessageContext } from "../types";

@Update()
export class TimezoneCommand {
	constructor(private readonly userService: UserService) {}

	@Auth()
	@Command("timezone")
	async handle(@Ctx() ctx: TextMessageContext, @CurrentUser() user: User): Promise<void> {
		const args = getCommandArgs(ctx.message.text);
		const currentTimezone = normalizeTimeZone(user.timezone);

		if (args.length === 0) {
			await ctx.reply(
				`🕒 Текущий часовой пояс: ${currentTimezone}\n\nЧтобы изменить, укажите IANA-название:\n/timezone Europe/Moscow\n/timezone Asia/Yekaterinburg\n/timezone Asia/Almaty`,
			);
			return;
		}

		const candidate = args[0].trim();
		if (!isValidTimeZone(candidate)) {
			await ctx.reply(
				`❌ Неизвестный часовой пояс "${candidate}".\nИспользуйте формат IANA, например: Europe/Moscow, Asia/Yekaterinburg, UTC.`,
			);
			return;
		}

		await this.userService.updateTimezone(user.id, candidate);
		await ctx.reply(`✅ Часовой пояс обновлён: ${candidate}`);
	}
}
