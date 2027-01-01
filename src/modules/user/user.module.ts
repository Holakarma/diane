import { Module } from "@nestjs/common";
import {
	CreateUserUseCase,
	FindUserByTelegramIdUseCase,
	UpdateUserTimezoneUseCase,
} from "./application";
import { UserRepository } from "./domain";
import { PrismaUserRepository } from "./infrastructure";
import { UserFacade } from "./user.facade";

@Module({
	providers: [
		{ provide: UserRepository, useClass: PrismaUserRepository },
		FindUserByTelegramIdUseCase,
		CreateUserUseCase,
		UpdateUserTimezoneUseCase,
		UserFacade,
	],
	exports: [UserFacade],
})
export class UserModule {}
