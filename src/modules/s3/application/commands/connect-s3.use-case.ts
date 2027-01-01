import { Injectable } from "@nestjs/common";
import { S3ConfigEntity, S3ConfigRepository, S3ConnectData, S3StorageGateway } from "../../domain";
import { normalizeS3Endpoint, requireS3Field } from "../../utils";

@Injectable()
export class ConnectS3UseCase {
	constructor(
		private readonly configRepository: S3ConfigRepository,
		private readonly storageGateway: S3StorageGateway,
	) {}

	async execute(userId: string, data: S3ConnectData): Promise<S3ConfigEntity> {
		const normalized: S3ConnectData = {
			endpoint: normalizeS3Endpoint(data.endpoint),
			region: requireS3Field(data.region, "region"),
			accessKeyId: requireS3Field(data.accessKeyId, "accessKeyId"),
			secretAccessKey: requireS3Field(data.secretAccessKey, "secretAccessKey"),
			bucket: requireS3Field(data.bucket, "bucket"),
		};

		await this.storageGateway.verifyBucketAccess(normalized);
		return this.configRepository.upsert(userId, normalized);
	}
}
