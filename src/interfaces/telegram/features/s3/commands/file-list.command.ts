import { Command, Ctx, Update } from "nestjs-telegraf";
import { formatS3ObjectList, S3Facade } from "@/modules/s3";
import { UserEntity } from "@/modules/user";
import { Auth, CurrentUser, getCommandArgs, TextMessageContext } from "../../../shared";

@Update()
export class FileListCommand {
	constructor(private readonly s3Facade: S3Facade) {}

	@Auth()
	@Command("file_list")
	async handle(@Ctx() ctx: TextMessageContext, @CurrentUser() user: UserEntity): Promise<void> {
		const config = await this.s3Facade.findByUserId(user.id);
		if (!config) {
			await ctx.reply(
				"⚠️ У вас ещё не подключено S3 хранилище.\nИспользуйте команду /s3_connect для настройки подключения.",
			);
			return;
		}

		const args = getCommandArgs(ctx.message?.text ?? "");
		if (args.length > 1) {
			await ctx.reply(
				"❌ Неверное количество аргументов.\nФормат: /file_list [prefix]\nПример: /file_list backups/",
			);
			return;
		}

		const [prefix] = args;
		try {
			const result = await this.s3Facade.listObjects(config, { prefix });
			if (result.objects.length === 0) {
				const emptyMessage = prefix
					? `📂 В бакете «${result.bucket}» объекты с префиксом «${prefix}» не найдены.`
					: `📂 В бакете «${result.bucket}» объекты не найдены.`;
				await ctx.reply(emptyMessage);
				return;
			}

			await ctx.reply(formatS3ObjectList(result));
		} catch (error) {
			const reason = error instanceof Error ? error.message : "неизвестная ошибка.";
			await ctx.reply(`❌ Ошибка при получении списка объектов из S3: ${reason}`);
		}
	}
}
