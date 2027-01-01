import { Module } from "@nestjs/common";
import { UserModule } from "@/modules/user";
import { AuthGuard } from "./guards";

@Module({ imports: [UserModule], providers: [AuthGuard], exports: [AuthGuard, UserModule] })
export class TelegramSharedModule {}
