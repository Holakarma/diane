import { S3ListResult } from "@/s3/types";

export const formatBytes = (bytes: number): string => {
	if (bytes <= 0) {
		return "0 B";
	}
	const units = ["B", "KB", "MB", "GB", "TB"];
	const unitIndex = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
	const value = bytes / 1024 ** unitIndex;
	const formatted = unitIndex === 0 ? value.toString() : value.toFixed(1);
	return `${formatted} ${units[unitIndex]}`;
};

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
