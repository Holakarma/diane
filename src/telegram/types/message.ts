import { Context, NarrowedContext } from "telegraf";
import { Message, Update } from "telegraf/types";

export type TextMessageContext = NarrowedContext<
	Context,
	Update.MessageUpdate<Message.TextMessage>
>;
