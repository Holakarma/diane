import { Command, Ctx, Update } from "nestjs-telegraf";
import { formatS3ObjectList, getCommandArgs } from "@/common";
import { S3Service } from "@/s3/s3.service";
import { User } from "../../../generated/prisma/client";
import { Auth, CurrentUser } from "../decorators";
import { TextMessageContext } from "../types";

@Update()
export class FileListCommand {
	constructor(private readonly s3Service: S3Service) {}

	@Auth()
	@Command("file_list")
	async handle(@Ctx() ctx: TextMessageContext, @CurrentUser() user: User) {
		const config = await this.s3Service.findByUserId(user.id);
		if (!config) {
			await ctx.reply(
				"⚠️ У вас ещё не подключено S3 хранилище.\nИспользуйте команду /s3_connect для настройки подключения.",
			);
			return;
		}

		const [prefix] = getCommandArgs(ctx.message?.text ?? "");
		try {
			const result = await this.s3Service.listObjects(config, { prefix });
			if (result.objects.length === 0) {
				await ctx.reply(`📂 В бакете «${result.bucket}» объекты не найдены.`);
				return;
			}

			await ctx.reply(formatS3ObjectList(result));
		} catch (error) {
			const reason = error instanceof Error ? error.message : "неизвестная ошибка.";
			await ctx.reply(`❌ Ошибка при получении списка объектов из S3: ${reason}`);
		}
	}
}
