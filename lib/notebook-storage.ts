import "server-only";

import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

type StorageConfig = {
  client: S3Client;
  bucket: string;
};

export class NotebookStorageConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotebookStorageConfigurationError";
  }
}

let storageClient: S3Client | undefined;

function getStorageConfig(): StorageConfig {
  const endpoint = process.env.S3_ENDPOINT;
  const region = process.env.S3_REGION;
  const bucket = process.env.S3_BUCKET;
  const accessKeyId = process.env.S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;

  if (!endpoint || !region || !bucket || !accessKeyId || !secretAccessKey) {
    throw new NotebookStorageConfigurationError("Notebook cover storage is not configured.");
  }

  let parsedEndpoint: URL;
  try {
    parsedEndpoint = new URL(endpoint);
  } catch {
    throw new NotebookStorageConfigurationError("Notebook cover storage endpoint is invalid.");
  }

  if (
    (parsedEndpoint.protocol !== "http:" && parsedEndpoint.protocol !== "https:") ||
    (process.env.NODE_ENV === "production" && parsedEndpoint.protocol !== "https:")
  ) {
    throw new NotebookStorageConfigurationError(
      "Notebook cover storage endpoint must use HTTPS in production.",
    );
  }

  storageClient ??= new S3Client({
    endpoint: parsedEndpoint.toString().replace(/\/+$/, ""),
    region,
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
  });

  return { client: storageClient, bucket };
}

export async function uploadNotebookCover(
  key: string,
  content: Uint8Array,
  contentType: string,
): Promise<void> {
  const { client, bucket } = getStorageConfig();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: content,
      ContentLength: content.byteLength,
      ContentType: contentType,
    }),
  );
}

export async function uploadNotebookAsset(
  key: string,
  content: Uint8Array,
  contentType: string,
  disposition: "inline" | "attachment",
  filename?: string,
): Promise<void> {
  const { client, bucket } = getStorageConfig();
  const contentDisposition =
    disposition === "attachment" && filename
      ? `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`
      : disposition;
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: content,
      ContentLength: content.byteLength,
      ContentType: contentType,
      ContentDisposition: contentDisposition,
    }),
  );
}

export async function deleteNotebookCover(key: string): Promise<void> {
  const { client, bucket } = getStorageConfig();
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

export async function getNotebookCover(key: string) {
  const { client, bucket } = getStorageConfig();
  return client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
}

export async function getNotebookAsset(key: string) {
  const { client, bucket } = getStorageConfig();
  return client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
}
