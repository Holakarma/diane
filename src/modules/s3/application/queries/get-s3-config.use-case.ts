import { Injectable } from "@nestjs/common";
import { S3ConfigEntity, S3ConfigRepository } from "../../domain";

@Injectable()
export class GetS3ConfigUseCase {
	constructor(private readonly configRepository: S3ConfigRepository) {}

	execute(userId: string): Promise<S3ConfigEntity | null> {
		return this.configRepository.findByUserId(userId);
	}
}
