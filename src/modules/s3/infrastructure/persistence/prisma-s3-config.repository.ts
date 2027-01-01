import { Injectable } from "@nestjs/common";
import { PrismaService } from "@/infrastructure";
import { S3ConfigEntity, S3ConfigRepository, S3ConnectData } from "../../domain";

@Injectable()
export class PrismaS3ConfigRepository extends S3ConfigRepository {
	constructor(private readonly prisma: PrismaService) {
		super();
	}

	async findByUserId(userId: string): Promise<S3ConfigEntity | null> {
		const record = await this.prisma.s3Config.findUnique({ where: { userId } });
		return record ? this.toEntity(record) : null;
	}

	async upsert(userId: string, data: S3ConnectData): Promise<S3ConfigEntity> {
		const record = await this.prisma.s3Config.upsert({
			where: { userId },
			create: { userId, ...data },
			update: data,
		});
		return this.toEntity(record);
	}

	private toEntity(record: {
		id: string;
		userId: string;
		endpoint: string;
		region: string;
		accessKeyId: string;
		secretAccessKey: string;
		bucket: string;
		createdAt: Date;
		updatedAt: Date;
	}): S3ConfigEntity {
		return {
			id: record.id,
			userId: record.userId,
			endpoint: record.endpoint,
			region: record.region,
			accessKeyId: record.accessKeyId,
			secretAccessKey: record.secretAccessKey,
			bucket: record.bucket,
			createdAt: record.createdAt,
			updatedAt: record.updatedAt,
		};
	}
}
