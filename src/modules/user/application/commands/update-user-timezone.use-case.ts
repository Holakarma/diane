import { Injectable } from "@nestjs/common";
import { UserEntity, UserRepository } from "../../domain";

@Injectable()
export class UpdateUserTimezoneUseCase {
	constructor(private readonly userRepository: UserRepository) {}

	execute(userId: string, timezone: string): Promise<UserEntity> {
		return this.userRepository.updateTimezone(userId, timezone);
	}
}
