import { Command, Ctx, Update } from "nestjs-telegraf";
import { UserEntity, UserFacade } from "@/modules/user";
import { isValidTimeZone, normalizeTimeZone } from "@/shared";
import { Auth, CurrentUser, getCommandArgs, TextMessageContext } from "../../../shared";

@Update()
export class TimezoneCommand {
	constructor(private readonly userFacade: UserFacade) {}

	@Auth()
	@Command("timezone")
	async handle(@Ctx() ctx: TextMessageContext, @CurrentUser() user: UserEntity): Promise<void> {
		const args = getCommandArgs(ctx.message.text);
		const currentTimezone = normalizeTimeZone(user.timezone);

		if (args.length === 0) {
			await ctx.reply(
				`🕒 Текущий часовой пояс: ${currentTimezone}\n\nФормат: /timezone [IANA]\nПримеры:\n/timezone Europe/Moscow\n/timezone Asia/Yekaterinburg\n/timezone Asia/Almaty`,
			);
			return;
		}

		if (args.length > 1) {
			await ctx.reply(
				"❌ Ожидается один аргумент — IANA-название часового пояса.\nФормат: /timezone <IANA>\nНапример: /timezone Europe/Moscow",
			);
			return;
		}

		const candidate = args[0].trim();
		if (!isValidTimeZone(candidate)) {
			await ctx.reply(
				`❌ Неизвестный часовой пояс «${candidate}».\nИспользуйте формат IANA, например: Europe/Moscow, Asia/Yekaterinburg, UTC.`,
			);
			return;
		}

		await this.userFacade.updateTimezone(user.id, candidate);
		await ctx.reply(`✅ Часовой пояс обновлён: ${candidate}`);
	}
}
