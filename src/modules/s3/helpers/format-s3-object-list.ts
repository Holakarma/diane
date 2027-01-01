import { formatBytes } from "@/shared";
import { S3ListResult } from "../domain";

export const formatS3ObjectList = (result: S3ListResult): string => {
	const header = `📂 Объекты в бакете «${result.bucket}» (показано ${result.objects.length}):\n`;
	const lines = result.objects.map((item, index) => {
		const sizeLabel = formatBytes(item.size);
		const dateLabel = item.lastModified
			? ` • ${item.lastModified.toLocaleDateString("ru-RU")}`
			: "";
		return `${index + 1}. ${item.key} (${sizeLabel}${dateLabel})`;
	});

	const footer = result.isTruncated ? "\n…показаны первые 10 объектов." : "";
	return `${header}\n${lines.join("\n")}${footer}`;
};
