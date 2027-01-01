import { Injectable } from "@nestjs/common";
import {
	ConnectS3UseCase,
	GetS3ConfigUseCase,
	ListS3BucketsUseCase,
	ListS3ObjectsUseCase,
} from "./application";
import {
	S3ConfigEntity,
	S3ConnectData,
	S3Credentials,
	S3ListObjectsOptions,
	S3ListResult,
} from "./domain";
import { normalizeS3Endpoint } from "./utils";

@Injectable()
export class S3Facade {
	constructor(
		private readonly getS3ConfigUseCase: GetS3ConfigUseCase,
		private readonly connectS3UseCase: ConnectS3UseCase,
		private readonly listS3BucketsUseCase: ListS3BucketsUseCase,
		private readonly listS3ObjectsUseCase: ListS3ObjectsUseCase,
	) {}

	normalizeEndpoint(rawEndpoint: string): string {
		return normalizeS3Endpoint(rawEndpoint);
	}

	findByUserId(userId: string): Promise<S3ConfigEntity | null> {
		return this.getS3ConfigUseCase.execute(userId);
	}

	connect(userId: string, data: S3ConnectData): Promise<S3ConfigEntity> {
		return this.connectS3UseCase.execute(userId, data);
	}

	listBuckets(credentials: S3Credentials): Promise<string[]> {
		return this.listS3BucketsUseCase.execute(credentials);
	}

	listObjects(config: S3ConfigEntity, options?: S3ListObjectsOptions): Promise<S3ListResult> {
		return this.listS3ObjectsUseCase.execute(config, options);
	}
}
