import { Injectable } from "@nestjs/common";
import { UserEntity, UserRepository } from "../../domain";
import { CreateUserInput } from "../dto";

@Injectable()
export class CreateUserUseCase {
	constructor(private readonly userRepository: UserRepository) {}

	execute(input: CreateUserInput): Promise<UserEntity> {
		return this.userRepository.create({
			username: input.username,
			telegramId: input.telegramId,
		});
	}
}
