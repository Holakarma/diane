-- CreateTable
CREATE TABLE "reminder_messages" (
    "id" TEXT NOT NULL,
    "reminder_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "chat_id" TEXT NOT NULL,
    "message_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reminder_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reminder_messages_user_id_chat_id_message_id_idx" ON "reminder_messages"("user_id", "chat_id", "message_id");

-- CreateIndex
CREATE UNIQUE INDEX "reminder_messages_chat_id_message_id_reminder_id_key" ON "reminder_messages"("chat_id", "message_id", "reminder_id");

-- AddForeignKey
ALTER TABLE "reminder_messages" ADD CONSTRAINT "reminder_messages_reminder_id_fkey" FOREIGN KEY ("reminder_id") REFERENCES "reminders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
