import { Injectable } from "@nestjs/common";
import {
	CreateUserInput,
	CreateUserUseCase,
	FindUserByTelegramIdUseCase,
	UpdateUserTimezoneUseCase,
} from "./application";
import { UserEntity } from "./domain";

@Injectable()
export class UserFacade {
	constructor(
		private readonly findUserByTelegramIdUseCase: FindUserByTelegramIdUseCase,
		private readonly createUserUseCase: CreateUserUseCase,
		private readonly updateUserTimezoneUseCase: UpdateUserTimezoneUseCase,
	) {}

	findByTelegramId(telegramId: string): Promise<UserEntity | null> {
		return this.findUserByTelegramIdUseCase.execute(telegramId);
	}

	create(input: CreateUserInput): Promise<UserEntity> {
		return this.createUserUseCase.execute(input);
	}

	updateTimezone(userId: string, timezone: string): Promise<UserEntity> {
		return this.updateUserTimezoneUseCase.execute(userId, timezone);
	}
}
