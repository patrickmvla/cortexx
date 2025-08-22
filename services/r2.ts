import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { v4 as uuidv4 } from "uuid";

class R2Service {
  private client: S3Client;
  private bucketName: string;
  private publicUrl: string;

  constructor() {
    const accountId = process.env.R2_ACCOUNT_ID;
    const accessKeyId = process.env.R2_ACCESS_KEY_ID;
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
    const bucketName = process.env.R2_BUCKET_NAME;
    const publicUrl = process.env.R2_PUBLIC_URL;

    if (
      !accountId ||
      !accessKeyId ||
      !secretAccessKey ||
      !bucketName ||
      !publicUrl
    ) {
      throw new Error("Missing required R2 environment variables");
    }

    this.bucketName = bucketName;
    this.publicUrl = publicUrl;

    this.client = new S3Client({
      region: "auto",
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }

  public async uploadFile(file: File): Promise<string> {
    const MAX_FILE_SIZE_MB = 10;
    if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
      throw new Error(`File size exceeds the ${MAX_FILE_SIZE_MB} MB limit.`);
    }

    const ALLOWED_MIME_TYPES = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "application/pdf",
      "text/markdown",
    ];
    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      throw new Error(
        `Invalid file type: ${
          file.type
        }. Allowed types are: ${ALLOWED_MIME_TYPES.join(", ")}`
      );
    }

    const sanitizedFileName = file.name.replace(/[^a-zA-Z0-9.\-_]/g, "");
    const fileKey = `${uuidv4()}-${sanitizedFileName}`;

    const command = new PutObjectCommand({
      Bucket: this.bucketName,
      Key: fileKey,

      Body: file.stream() as any,
      ContentType: file.type,
      ContentLength: file.size,
    });

    try {
      await this.client.send(command);

      const publicFileUrl = new URL(fileKey, this.publicUrl);
      return publicFileUrl.href;
    } catch (error) {
      console.error("Failed to upload file to R2:", error);
      throw new Error("Could not upload file.");
    }
  }
}

export const r2Service = new R2Service();
