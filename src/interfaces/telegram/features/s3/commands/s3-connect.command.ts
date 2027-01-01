import { Command, Ctx, Update } from "nestjs-telegraf";
import { S3Facade } from "@/modules/s3";
import { UserEntity } from "@/modules/user";
import { Auth, CurrentUser, getCommandArgs, TextMessageContext } from "../../../shared";
import { S3_CONNECT_SCENE_ID, S3WizardContext } from "../wizards";

@Update()
export class S3ConnectCommand {
	constructor(private readonly s3Facade: S3Facade) {}

	@Auth()
	@Command("s3_connect")
	async handle(
		@Ctx() ctx: TextMessageContext & S3WizardContext,
		@CurrentUser() user: UserEntity,
	): Promise<void> {
		const args = getCommandArgs(ctx.message?.text ?? "");
		if (args.length === 0) {
			await ctx.scene.enter(S3_CONNECT_SCENE_ID, { userId: user.id });
			return;
		}

		if (args.length !== 5) {
			await ctx.reply(
				"❌ Неверное количество аргументов. Используйте /s3_connect для пошаговой настройки или:\n/s3_connect <endpoint> <region> <accessKeyId> <secretAccessKey> <bucket>",
			);
			return;
		}

		const [endpoint, region, accessKeyId, secretAccessKey, bucket] = args;
		try {
			const saved = await this.s3Facade.connect(user.id, {
				endpoint,
				region,
				accessKeyId,
				secretAccessKey,
				bucket,
			});
			await ctx.reply(
				`✅ S3 хранилище успешно подключено и сохранено!\n\n• Endpoint: ${saved.endpoint}\n• Region: ${saved.region}\n• Bucket: ${saved.bucket}\n\nИспользуйте /file_list [prefix] для просмотра до 10 объектов из бакета.`,
			);
		} catch (error) {
			const reason = error instanceof Error ? error.message : "неизвестная ошибка.";
			await ctx.reply(
				`❌ Не удалось подключиться к S3: ${reason}\n\nПроверьте данные и повторите попытку через /s3_connect.`,
			);
		}
	}
}
