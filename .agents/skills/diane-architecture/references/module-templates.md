# Diane Module Scaffolding Templates

## 1. Abstract Port (`domain/ports/<name>.repository.ts`)

```ts
import { ExampleEntity } from "../entities";

export abstract class ExampleRepository {
	abstract findById(id: string): Promise<ExampleEntity | null>;
	abstract save(entity: ExampleEntity): Promise<ExampleEntity>;
}
```

## 2. Use Case (`application/commands/<action>-<name>.use-case.ts`)

```ts
import { Injectable } from "@nestjs/common";
import { ExampleEntity, ExampleRepository } from "../../domain";

export interface CreateExampleInput {
	userId: string;
	title: string;
}

@Injectable()
export class CreateExampleUseCase {
	constructor(private readonly exampleRepository: ExampleRepository) {}

	async execute(input: CreateExampleInput): Promise<ExampleEntity> {
		const trimmedTitle = input.title.trim();
		if (!trimmedTitle) {
			throw new Error("Title cannot be empty");
		}
		// Delegate persistence through abstract port
		return this.exampleRepository.save({
			id: "",
			userId: input.userId,
			title: trimmedTitle,
		});
	}
}
```

## 3. Thin Facade (`<feature>.facade.ts`)

```ts
import { Injectable } from "@nestjs/common";
import { CreateExampleInput, CreateExampleUseCase } from "./application";
import { ExampleEntity } from "./domain";

@Injectable()
export class ExampleFacade {
	constructor(private readonly createExampleUseCase: CreateExampleUseCase) {}

	create(input: CreateExampleInput): Promise<ExampleEntity> {
		return this.createExampleUseCase.execute(input);
	}
}
```

## 4. Module Wiring (`<feature>.module.ts`)

```ts
import { Module } from "@nestjs/common";
import { CreateExampleUseCase } from "./application";
import { ExampleRepository } from "./domain";
import { ExampleFacade } from "./example.facade";
import { PrismaExampleRepository } from "./infrastructure";

@Module({
	providers: [
		{ provide: ExampleRepository, useClass: PrismaExampleRepository },
		CreateExampleUseCase,
		ExampleFacade,
	],
	exports: [ExampleFacade],
})
export class ExampleModule {}
```

## 5. Public API Barrel (`index.ts`)

```ts
export * from "./application/dto";
export * from "./domain/entities";
export * from "./domain/errors";
export * from "./domain/events";
export { ExampleFacade } from "./example.facade";
export { ExampleModule } from "./example.module";
```

*(Export only what external modules or transport adapters genuinely need — never export `infrastructure/` adapters or internal repositories.)*
