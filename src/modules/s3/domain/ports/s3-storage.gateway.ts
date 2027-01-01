import { S3ConnectData, S3Credentials, S3ListObjectsOptions, S3ListResult } from "../entities";

export abstract class S3StorageGateway {
	abstract verifyBucketAccess(config: S3ConnectData): Promise<void>;
	abstract listBuckets(credentials: S3Credentials): Promise<string[]>;
	abstract listObjects(
		config: S3ConnectData,
		options?: S3ListObjectsOptions,
	): Promise<S3ListResult>;
}
