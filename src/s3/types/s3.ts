export interface S3Credentials {
	endpoint: string;
	region: string;
	accessKeyId: string;
	secretAccessKey: string;
}

export interface S3ConnectData extends S3Credentials {
	bucket: string;
}

export interface S3ObjectItem {
	key: string;
	size: number;
	lastModified?: Date;
	etag?: string;
}

export interface S3ListResult {
	bucket: string;
	objects: S3ObjectItem[];
	isTruncated: boolean;
}
