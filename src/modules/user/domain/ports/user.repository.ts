import { UserEntity } from "../entities";

export interface CreateUserRecord {
	username: string;
	telegramId: string;
}

export abstract class UserRepository {
	abstract findByTelegramId(telegramId: string): Promise<UserEntity | null>;
	abstract create(data: CreateUserRecord): Promise<UserEntity>;
	abstract updateTimezone(userId: string, timezone: string): Promise<UserEntity>;
}
