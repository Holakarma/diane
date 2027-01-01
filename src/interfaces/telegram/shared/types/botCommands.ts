export interface TelegramBotCommandDefinition {
	command: string;
	args?: string;
	menuDescription: string;
	helpDescription: string;
}
