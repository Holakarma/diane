import { Module } from "@nestjs/common";
import { S3Module } from "@/modules/s3";
import { UserModule } from "@/modules/user";
import { TelegramSharedModule } from "../../shared";
import { FileListCommand, S3ConnectCommand } from "./commands";
import { S3ConnectWizard } from "./wizards";

@Module({
	imports: [TelegramSharedModule, S3Module, UserModule],
	providers: [S3ConnectWizard, S3ConnectCommand, FileListCommand],
})
export class TelegramS3Module {}
