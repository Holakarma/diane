import { TELEGRAM_BOT_COMMANDS } from "../constants";
import { TelegramBotCommandDefinition } from "../types";

export const formatBotCommandsHelp = (
	commands: readonly TelegramBotCommandDefinition[] = TELEGRAM_BOT_COMMANDS,
): string => {
	const lines = commands.map(({ command, args, helpDescription }) => {
		const signature = args ? `/${command} ${args}` : `/${command}`;
		return `${signature} — ${helpDescription}`;
	});

	return [
		"Доступные команды (<обязательный>, [необязательный]):",
		...lines,
		"",
		"Также можете просто писать в чат — ассистент поможет создать, посмотреть или отменить напоминание (требуется /gemini_connect).",
	].join("\n");
};
