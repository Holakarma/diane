import { Injectable } from "@nestjs/common";
import { S3Credentials, S3StorageGateway } from "../../domain";
import { normalizeS3Endpoint, requireS3Field } from "../../utils";

@Injectable()
export class ListS3BucketsUseCase {
	constructor(private readonly storageGateway: S3StorageGateway) {}

	execute(credentials: S3Credentials): Promise<string[]> {
		return this.storageGateway.listBuckets({
			endpoint: normalizeS3Endpoint(credentials.endpoint),
			region: requireS3Field(credentials.region, "region"),
			accessKeyId: requireS3Field(credentials.accessKeyId, "accessKeyId"),
			secretAccessKey: requireS3Field(credentials.secretAccessKey, "secretAccessKey"),
		});
	}
}
