import { ListBucketsCommand, ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";
import { Injectable } from "@nestjs/common";
import { S3Config } from "../../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { S3ConnectData, S3Credentials, S3ListResult } from "./types";

export const DEFAULT_FILE_LIST_LIMIT = 10;

@Injectable()
export class S3Service {
	constructor(private readonly prisma: PrismaService) {}

	normalizeEndpoint(rawEndpoint: string): string {
		const trimmed = rawEndpoint.trim();
		if (!trimmed) {
			throw new Error("Endpoint не может быть пустым.");
		}

		let parsed: URL;
		try {
			parsed = new URL(trimmed);
		} catch {
			throw new Error("Некорректный endpoint URL. Укажите адрес с http:// или https://.");
		}

		if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
			throw new Error("Endpoint должен использовать протокол http:// или https://.");
		}

		return parsed.toString().replace(/\/+$/, "");
	}

	async findByUserId(userId: string): Promise<S3Config | null> {
		return this.prisma.s3Config.findUnique({ where: { userId } });
	}

	async connect(userId: string, data: S3ConnectData): Promise<S3Config> {
		const normalized: S3ConnectData = {
			endpoint: this.normalizeEndpoint(data.endpoint),
			region: this.requireField(data.region, "region"),
			accessKeyId: this.requireField(data.accessKeyId, "accessKeyId"),
			secretAccessKey: this.requireField(data.secretAccessKey, "secretAccessKey"),
			bucket: this.requireField(data.bucket, "bucket"),
		};

		const client = this.createClient(normalized);
		await client.send(new ListObjectsV2Command({ Bucket: normalized.bucket, MaxKeys: 1 }));

		return this.prisma.s3Config.upsert({
			where: { userId },
			create: { userId, ...normalized },
			update: normalized,
		});
	}

	async listBuckets(credentials: S3Credentials): Promise<string[]> {
		const client = this.createClient({
			endpoint: this.normalizeEndpoint(credentials.endpoint),
			region: this.requireField(credentials.region, "region"),
			accessKeyId: this.requireField(credentials.accessKeyId, "accessKeyId"),
			secretAccessKey: this.requireField(credentials.secretAccessKey, "secretAccessKey"),
		});

		const response = await client.send(new ListBucketsCommand({}));
		return (response.Buckets ?? [])
			.map((bucket) => bucket.Name)
			.filter((name): name is string => Boolean(name));
	}

	async listObjects(
		config: S3Config,
		options: { limit?: number; prefix?: string } = {},
	): Promise<S3ListResult> {
		const client = this.createClient(config);
		const response = await client.send(
			new ListObjectsV2Command({
				Bucket: config.bucket,
				MaxKeys: options.limit ?? DEFAULT_FILE_LIST_LIMIT,
				Prefix: options.prefix,
			}),
		);

		const objects = (response.Contents ?? [])
			.filter((item): item is typeof item & { Key: string } => Boolean(item.Key))
			.map((item) => ({
				key: item.Key,
				size: item.Size ?? 0,
				lastModified: item.LastModified,
				etag: item.ETag,
			}));

		return { bucket: config.bucket, objects, isTruncated: Boolean(response.IsTruncated) };
	}

	private createClient(credentials: S3Credentials): S3Client {
		return new S3Client({
			endpoint: credentials.endpoint,
			region: credentials.region,
			credentials: {
				accessKeyId: credentials.accessKeyId,
				secretAccessKey: credentials.secretAccessKey,
			},
			forcePathStyle: true,
		});
	}

	private requireField(value: string, fieldName: string): string {
		const trimmed = value.trim();
		if (!trimmed) {
			throw new Error(`Поле ${fieldName} не может быть пустым.`);
		}
		return trimmed;
	}
}
