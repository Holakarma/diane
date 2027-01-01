import { ListBucketsCommand, ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";
import { Injectable } from "@nestjs/common";
import { DEFAULT_FILE_LIST_LIMIT } from "../../constants";
import {
	S3ConnectData,
	S3Credentials,
	S3ListObjectsOptions,
	S3ListResult,
	S3StorageGateway,
} from "../../domain";

@Injectable()
export class AwsS3StorageGateway extends S3StorageGateway {
	async verifyBucketAccess(config: S3ConnectData): Promise<void> {
		const client = this.createClient(config);
		await client.send(new ListObjectsV2Command({ Bucket: config.bucket, MaxKeys: 1 }));
	}

	async listBuckets(credentials: S3Credentials): Promise<string[]> {
		const client = this.createClient(credentials);
		const response = await client.send(new ListBucketsCommand({}));
		return (response.Buckets ?? [])
			.map((bucket) => bucket.Name)
			.filter((name): name is string => Boolean(name));
	}

	async listObjects(
		config: S3ConnectData,
		options: S3ListObjectsOptions = {},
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
}
