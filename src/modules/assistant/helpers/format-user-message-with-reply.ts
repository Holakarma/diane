export const formatUserMessageWithReply = (
	message: string,
	replyToMessageText?: string | null,
): string => {
	const quoted = replyToMessageText?.trim();
	if (!quoted) {
		return message;
	}

	return `Сообщение, на которое отвечает пользователь:\n"""\n${quoted}\n"""\n\nОтвет пользователя:\n${message}`;
};
