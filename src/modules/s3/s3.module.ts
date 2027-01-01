import { Module } from "@nestjs/common";
import {
	ConnectS3UseCase,
	GetS3ConfigUseCase,
	ListS3BucketsUseCase,
	ListS3ObjectsUseCase,
} from "./application";
import { S3ConfigRepository, S3StorageGateway } from "./domain";
import { AwsS3StorageGateway, PrismaS3ConfigRepository } from "./infrastructure";
import { S3Facade } from "./s3.facade";

@Module({
	providers: [
		{ provide: S3ConfigRepository, useClass: PrismaS3ConfigRepository },
		{ provide: S3StorageGateway, useClass: AwsS3StorageGateway },
		GetS3ConfigUseCase,
		ConnectS3UseCase,
		ListS3BucketsUseCase,
		ListS3ObjectsUseCase,
		S3Facade,
	],
	exports: [S3Facade],
})
export class S3Module {}
