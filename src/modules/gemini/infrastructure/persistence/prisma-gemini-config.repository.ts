import { Injectable } from "@nestjs/common";
import { PrismaService } from "@/infrastructure";
import { GeminiConfigEntity, GeminiConfigRepository } from "../../domain";

@Injectable()
export class PrismaGeminiConfigRepository extends GeminiConfigRepository {
	constructor(private readonly prisma: PrismaService) {
		super();
	}

	async findByUserId(userId: string): Promise<GeminiConfigEntity | null> {
		const record = await this.prisma.geminiConfig.findUnique({ where: { userId } });
		return record ? this.toEntity(record) : null;
	}

	async upsert(
		userId: string,
		apiKey: string,
		proxyUrl?: string | null,
	): Promise<GeminiConfigEntity> {
		const record = await this.prisma.geminiConfig.upsert({
			where: { userId },
			create: { userId, apiKey, ...(proxyUrl !== undefined ? { proxyUrl } : {}) },
			update: { apiKey, ...(proxyUrl !== undefined ? { proxyUrl } : {}) },
		});
		return this.toEntity(record);
	}

	async updateProxyUrl(userId: string, proxyUrl: string | null): Promise<GeminiConfigEntity> {
		const record = await this.prisma.geminiConfig.update({
			where: { userId },
			data: { proxyUrl, ...(proxyUrl === null ? { proxyEnabled: false } : {}) },
		});
		return this.toEntity(record);
	}

	async updateProxyEnabled(userId: string, enabled: boolean): Promise<GeminiConfigEntity> {
		const record = await this.prisma.geminiConfig.update({
			where: { userId },
			data: { proxyEnabled: enabled },
		});
		return this.toEntity(record);
	}

	private toEntity(record: {
		id: string;
		userId: string;
		apiKey: string;
		proxyUrl: string | null;
		proxyEnabled: boolean;
	}): GeminiConfigEntity {
		return {
			id: record.id,
			userId: record.userId,
			apiKey: record.apiKey,
			proxyUrl: record.proxyUrl,
			proxyEnabled: record.proxyEnabled,
		};
	}
}
