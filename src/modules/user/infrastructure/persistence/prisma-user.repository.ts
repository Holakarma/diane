import { Injectable } from "@nestjs/common";
import { PrismaService } from "@/infrastructure";
import { CreateUserRecord, UserEntity, UserRepository } from "../../domain";

@Injectable()
export class PrismaUserRepository extends UserRepository {
	constructor(private readonly prisma: PrismaService) {
		super();
	}

	async findByTelegramId(telegramId: string): Promise<UserEntity | null> {
		const record = await this.prisma.user.findUnique({ where: { telegramId } });
		return record ? this.toEntity(record) : null;
	}

	async create(data: CreateUserRecord): Promise<UserEntity> {
		const record = await this.prisma.user.create({
			data: { username: data.username, telegramId: data.telegramId },
		});
		return this.toEntity(record);
	}

	async updateTimezone(userId: string, timezone: string): Promise<UserEntity> {
		const record = await this.prisma.user.update({ where: { id: userId }, data: { timezone } });
		return this.toEntity(record);
	}

	private toEntity(record: {
		id: string;
		username: string;
		telegramId: string;
		timezone: string;
		createdAt: Date;
	}): UserEntity {
		return {
			id: record.id,
			username: record.username,
			telegramId: record.telegramId,
			timezone: record.timezone,
			createdAt: record.createdAt,
		};
	}
}
