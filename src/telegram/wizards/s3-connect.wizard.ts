import { Command, Ctx, Next, Wizard, WizardStep } from "nestjs-telegraf";
import { Scenes } from "telegraf";
import { S3Service } from "@/s3/s3.service";
import { UserService } from "@/user/user.service";

export const S3_CONNECT_SCENE_ID = "s3-connect-wizard";

export interface S3WizardState extends Scenes.WizardSessionData {
	userId?: string;
	endpoint?: string;
	region?: string;
	accessKeyId?: string;
	secretAccessKey?: string;
}

export type S3WizardContext = Scenes.WizardContext<S3WizardState>;

@Wizard(S3_CONNECT_SCENE_ID)
export class S3ConnectWizard {
	constructor(
		private readonly s3Service: S3Service,
		private readonly userService: UserService,
	) {}

	@Command("cancel")
	async onCancel(@Ctx() ctx: S3WizardContext): Promise<void> {
		await ctx.reply("❌ Настройка S3 отменена.");
		await ctx.scene.leave();
	}

	@WizardStep(1)
	async onEnter(@Ctx() ctx: S3WizardContext): Promise<void> {
		await ctx.reply(
			"🔗 Настройка подключения к S3.\n\nШаг 1/5: Введите endpoint (например, https://s3.yandexcloud.net):\n\nДля отмены отправьте /cancel.",
		);
		ctx.wizard.next();
	}

	@WizardStep(2)
	async onEndpoint(
		@Ctx() ctx: S3WizardContext,
		@Next() next: () => Promise<void>,
	): Promise<void> {
		const text = await this.extractTextOrPassCommand(ctx, next);
		if (text === null) {
			return;
		}

		try {
			this.getState(ctx).endpoint = this.s3Service.normalizeEndpoint(text);
		} catch (error) {
			const message = error instanceof Error ? error.message : "Некорректный endpoint.";
			await ctx.reply(`❌ ${message}`);
			return;
		}

		await ctx.reply("Шаг 2/5: Введите region (например, ru-central1 или us-east-1):");
		ctx.wizard.next();
	}

	@WizardStep(3)
	async onRegion(@Ctx() ctx: S3WizardContext, @Next() next: () => Promise<void>): Promise<void> {
		const text = await this.extractTextOrPassCommand(ctx, next);
		if (text === null) {
			return;
		}

		this.getState(ctx).region = text;
		await ctx.reply("Шаг 3/5: Введите Access Key ID:");
		ctx.wizard.next();
	}

	@WizardStep(4)
	async onAccessKeyId(
		@Ctx() ctx: S3WizardContext,
		@Next() next: () => Promise<void>,
	): Promise<void> {
		const text = await this.extractTextOrPassCommand(ctx, next);
		if (text === null) {
			return;
		}

		this.getState(ctx).accessKeyId = text;
		await ctx.reply("Шаг 4/5: Введите Secret Access Key:");
		ctx.wizard.next();
	}

	@WizardStep(5)
	async onSecretAccessKey(
		@Ctx() ctx: S3WizardContext,
		@Next() next: () => Promise<void>,
	): Promise<void> {
		const text = await this.extractTextOrPassCommand(ctx, next);
		if (text === null) {
			return;
		}

		const state = this.getState(ctx);
		state.secretAccessKey = text;

		try {
			await ctx.deleteMessage();
		} catch {
			// Ignore if Telegram forbids deleting the message in this chat.
		}

		let availableBuckets: string[] = [];
		if (state.endpoint && state.region && state.accessKeyId) {
			try {
				availableBuckets = await this.s3Service.listBuckets({
					endpoint: state.endpoint,
					region: state.region,
					accessKeyId: state.accessKeyId,
					secretAccessKey: text,
				});
			} catch {
				availableBuckets = [];
			}
		}

		const preview = availableBuckets
			.slice(0, 10)
			.map((name) => `• ${name}`)
			.join("\n");
		const bucketPrompt =
			availableBuckets.length === 0
				? "Шаг 5/5: Введите название бакета (bucket):"
				: `Шаг 5/5: Введите название бакета (bucket).\n\nНайденные бакеты:\n${preview}`;

		await ctx.reply(bucketPrompt);
		ctx.wizard.next();
	}

	@WizardStep(6)
	async onBucket(@Ctx() ctx: S3WizardContext, @Next() next: () => Promise<void>): Promise<void> {
		const bucket = await this.extractTextOrPassCommand(ctx, next);
		if (bucket === null) {
			return;
		}

		const state = this.getState(ctx);
		const userId = await this.resolveUserId(ctx, state);
		if (
			!userId ||
			!state.endpoint ||
			!state.region ||
			!state.accessKeyId ||
			!state.secretAccessKey
		) {
			await ctx.reply(
				"❌ Не удалось подключиться к S3: сессия настройки устарела.\n\nПроверьте данные и повторите попытку через /s3_connect.",
			);
			await ctx.scene.leave();
			return;
		}

		try {
			const saved = await this.s3Service.connect(userId, {
				endpoint: state.endpoint,
				region: state.region,
				accessKeyId: state.accessKeyId,
				secretAccessKey: state.secretAccessKey,
				bucket,
			});

			await ctx.reply(
				`✅ S3 хранилище успешно подключено и сохранено!\n\n• Endpoint: ${saved.endpoint}\n• Region: ${saved.region}\n• Bucket: ${saved.bucket}\n\nИспользуйте /file_list для вывода 10 объектов из бакета.`,
			);
		} catch (error) {
			const reason = error instanceof Error ? error.message : "неизвестная ошибка.";
			await ctx.reply(
				`❌ Не удалось подключиться к S3: ${reason}\n\nПроверьте данные и повторите попытку через /s3_connect.`,
			);
		} finally {
			await ctx.scene.leave();
		}
	}

	private getState(ctx: S3WizardContext): S3WizardState {
		return ctx.wizard.state as S3WizardState;
	}

	private async resolveUserId(
		ctx: S3WizardContext,
		state: S3WizardState,
	): Promise<string | null> {
		if (state.userId) {
			return state.userId;
		}
		const telegramId = ctx.from?.id.toString();
		if (!telegramId) {
			return null;
		}
		const user = await this.userService.findByTelegramId(telegramId);
		return user?.id ?? null;
	}

	private async extractTextOrPassCommand(
		ctx: S3WizardContext,
		next: () => Promise<void>,
	): Promise<string | null> {
		const message = ctx.message;
		const text = message && "text" in message ? message.text.trim() : "";
		if (!text) {
			await ctx.reply(
				"⚠️ Пожалуйста, отправьте значение текстовым сообщением (или /cancel для отмены).",
			);
			return null;
		}

		if (text.startsWith("/")) {
			await ctx.scene.leave();
			await next();
			return null;
		}

		return text;
	}
}
