import { Injectable } from "@nestjs/common";
import { DEFAULT_FILE_LIST_LIMIT } from "../../constants";
import { S3ConfigEntity, S3ListObjectsOptions, S3ListResult, S3StorageGateway } from "../../domain";

@Injectable()
export class ListS3ObjectsUseCase {
	constructor(private readonly storageGateway: S3StorageGateway) {}

	execute(config: S3ConfigEntity, options: S3ListObjectsOptions = {}): Promise<S3ListResult> {
		return this.storageGateway.listObjects(config, {
			limit: options.limit ?? DEFAULT_FILE_LIST_LIMIT,
			prefix: options.prefix,
		});
	}
}
