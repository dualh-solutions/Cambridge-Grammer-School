import { S3Client } from '@aws-sdk/client-s3';

let cachedClient: S3Client | null = null;

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

/**
 * Returns a singleton S3-compatible client configured for Cloudflare R2.
 */
export function getR2Client(): S3Client {
  if (cachedClient) {
    return cachedClient;
  }

  const accountId = requireEnv('R2_ACCOUNT_ID');
  if (!/^[a-zA-Z0-9-]+$/.test(accountId)) {
    throw new Error('Invalid R2_ACCOUNT_ID format');
  }
  const accessKeyId = requireEnv('R2_ACCESS_KEY_ID');
  const secretAccessKey = requireEnv('R2_SECRET_ACCESS_KEY');

  cachedClient = new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });

  return cachedClient;
}

export function getR2Bucket(): string {
  return requireEnv('R2_BUCKET');
}
