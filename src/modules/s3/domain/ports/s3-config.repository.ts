import { S3ConfigEntity, S3ConnectData } from "../entities";

export abstract class S3ConfigRepository {
	abstract findByUserId(userId: string): Promise<S3ConfigEntity | null>;
	abstract upsert(userId: string, data: S3ConnectData): Promise<S3ConfigEntity>;
}
