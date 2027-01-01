import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class UserService {
	constructor(private readonly prisma: PrismaService) {}

	async findByTelegramId(telegramId: string) {
		return this.prisma.user.findUnique({ where: { telegramId } });
	}

	async create(data: { username: string; telegramId: string }) {
		return this.prisma.user.create({
			data: { username: data.username, telegramId: data.telegramId },
		});
	}

	async updateTimezone(userId: string, timezone: string) {
		return this.prisma.user.update({ where: { id: userId }, data: { timezone } });
	}
}
