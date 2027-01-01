import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";

async function bootstrap() {
	const app = await NestFactory.create(AppModule);

	const port = process.env.PORT || 3000;
	app.listen(port);

	// Graceful shutdown
	const signals: NodeJS.Signals[] = ["SIGINT", "SIGTERM"];
	for (const signal of signals) {
		process.on(signal, async () => {
			await app.close();
			process.exit(0);
		});
	}
}

bootstrap();
