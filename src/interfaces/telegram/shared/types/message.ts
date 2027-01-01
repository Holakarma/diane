import { Context, NarrowedContext } from "telegraf";
import { Message, Update } from "telegraf/types";

export type TextMessageContext = NarrowedContext<
	Context,
	Update.MessageUpdate<Message.TextMessage>
>;

export interface SessionWithScenes {
	__scenes?: { current?: string };
}
