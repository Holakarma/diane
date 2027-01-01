import { Injectable } from "@nestjs/common";
import { UserEntity, UserRepository } from "../../domain";

@Injectable()
export class FindUserByTelegramIdUseCase {
	constructor(private readonly userRepository: UserRepository) {}

	execute(telegramId: string): Promise<UserEntity | null> {
		return this.userRepository.findByTelegramId(telegramId);
	}
}
