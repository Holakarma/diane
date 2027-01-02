import { Injectable } from "@nestjs/common";
import { PrismaService } from "@/infrastructure";
import {
	GeminiConfig,
	GeminiKeyStatus as PrismaGeminiKeyStatus,
} from "../../../../../generated/prisma/client";
import {
	GeminiConfigEntity,
	GeminiConfigRepository,
	GeminiKeyStatus,
	GeminiValidationRecord,
} from "../../domain";

const toValidationColumns = (validation?: GeminiValidationRecord) =>
	validation
		? {
				validationStatus: validation.status as PrismaGeminiKeyStatus,
				validationError: validation.error,
				validatedAt: validation.validatedAt,
			}
		: {};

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
		validation?: GeminiValidationRecord,
	): Promise<GeminiConfigEntity> {
		const validationColumns = toValidationColumns(validation);
		const record = await this.prisma.geminiConfig.upsert({
			where: { userId },
			create: {
				userId,
				apiKey,
				...(proxyUrl !== undefined ? { proxyUrl } : {}),
				...validationColumns,
			},
			update: {
				apiKey,
				...(proxyUrl !== undefined ? { proxyUrl } : {}),
				...validationColumns,
			},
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

	async updateValidationStatus(
		userId: string,
		validation: GeminiValidationRecord,
	): Promise<GeminiConfigEntity> {
		const record = await this.prisma.geminiConfig.update({
			where: { userId },
			data: toValidationColumns(validation),
		});
		return this.toEntity(record);
	}

	private toEntity(record: GeminiConfig): GeminiConfigEntity {
		return {
			id: record.id,
			userId: record.userId,
			apiKey: record.apiKey,
			proxyUrl: record.proxyUrl,
			proxyEnabled: record.proxyEnabled,
			validationStatus: record.validationStatus as GeminiKeyStatus,
			validationError: record.validationError,
			validatedAt: record.validatedAt,
		};
	}
}
