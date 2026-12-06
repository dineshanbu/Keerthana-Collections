import crypto from 'crypto';
import { eq } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import { secureIntegrations } from '../../src/db/schema.ts';

function getCryptoSecret(): string {
  return (
    process.env.CONFIG_ENCRYPTION_KEY ||
    process.env.JWT_SECRET ||
    'aarini-dev-fallback-secret-change-in-production'
  );
}

function deriveAesKey(): Buffer {
  return crypto.createHash('sha256').update(getCryptoSecret()).digest();
}

export function encryptSecrets(payload: Record<string, string | undefined | null>): string {
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(payload)) {
    if (typeof v === 'string' && v.length > 0) clean[k] = v;
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(clean), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptSecrets(blob?: string | null): Record<string, string> {
  if (!blob) return {};
  try {
    const parts = blob.split(':');
    if (parts.length !== 3) return {};
    const iv = Buffer.from(parts[0], 'base64');
    const tag = Buffer.from(parts[1], 'base64');
    const data = Buffer.from(parts[2], 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', deriveAesKey(), iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    return JSON.parse(decrypted) as Record<string, string>;
  } catch {
    return {};
  }
}

export function maskSecret(value?: string | null): string {
  if (!value) return '';
  if (value.length <= 4) return '••••';
  return `${'•'.repeat(Math.min(10, value.length - 4))}${value.slice(-4)}`;
}

export function hashOtp(purpose: string, email: string, code: string): string {
  return crypto
    .createHmac('sha256', getCryptoSecret())
    .update(`${purpose}:${email.toLowerCase().trim()}:${code.trim()}`)
    .digest('hex');
}

export function signUnsubscribeToken(userId: number, email: string): string {
  const cleanEmail = email.toLowerCase().trim();
  const payload = Buffer.from(JSON.stringify({ uid: userId, email: cleanEmail }), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getCryptoSecret()).update(`unsub:${payload}`).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyUnsubscribeToken(token: string): { uid: number; email: string } | null {
  try {
    const [payload, sig] = String(token || '').split('.');
    if (!payload || !sig) return null;
    const expected = crypto.createHmac('sha256', getCryptoSecret()).update(`unsub:${payload}`).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed?.uid || !parsed?.email) return null;
    return { uid: Number(parsed.uid), email: String(parsed.email).toLowerCase() };
  } catch {
    return null;
  }
}

export async function getIntegrationRecord(integrationKey: 'smtp' | 'google_auth' | 'razorpay') {
  const [row] = await db
    .select()
    .from(secureIntegrations)
    .where(eq(secureIntegrations.integrationKey, integrationKey))
    .limit(1);
  const secrets = decryptSecrets(row?.encryptedSecrets);
  return {
    row: row || null,
    config: (row?.configJson as Record<string, any>) || {},
    secrets,
    isEnabled: Boolean(row?.isEnabled),
    statusLabel: row?.statusLabel || 'Not Configured',
  };
}

export async function upsertIntegrationRecord(input: {
  integrationKey: 'smtp' | 'google_auth' | 'razorpay';
  config: Record<string, any>;
  newSecrets?: Record<string, string | undefined>;
  isEnabled: boolean;
  statusLabel: string;
  updatedByEmail?: string;
  lastTestedAt?: Date | null;
  lastTestStatus?: string | null;
  lastTestError?: string | null;
}) {
  const existing = await getIntegrationRecord(input.integrationKey);
  const mergedSecrets: Record<string, string> = { ...existing.secrets };
  if (input.newSecrets) {
    for (const [k, v] of Object.entries(input.newSecrets)) {
      if (v === '__CLEAR__') {
        delete mergedSecrets[k];
      } else if (typeof v === 'string' && v.trim() !== '') {
        mergedSecrets[k] = v.trim();
      }
    }
  }
  const encryptedSecrets = Object.keys(mergedSecrets).length > 0 ? encryptSecrets(mergedSecrets) : null;
  const now = new Date();

  if (existing.row) {
    const [updated] = await db
      .update(secureIntegrations)
      .set({
        configJson: input.config,
        encryptedSecrets,
        isEnabled: input.isEnabled,
        statusLabel: input.statusLabel,
        updatedByEmail: input.updatedByEmail ?? existing.row.updatedByEmail,
        lastTestedAt: input.lastTestedAt !== undefined ? input.lastTestedAt : existing.row.lastTestedAt,
        lastTestStatus: input.lastTestStatus !== undefined ? input.lastTestStatus : existing.row.lastTestStatus,
        lastTestError: input.lastTestError !== undefined ? input.lastTestError : existing.row.lastTestError,
        updatedAt: now,
      })
      .where(eq(secureIntegrations.id, existing.row.id))
      .returning();
    return updated;
  }

  const [created] = await db
    .insert(secureIntegrations)
    .values({
      integrationKey: input.integrationKey,
      configJson: input.config,
      encryptedSecrets,
      isEnabled: input.isEnabled,
      statusLabel: input.statusLabel,
      updatedByEmail: input.updatedByEmail || null,
      lastTestedAt: input.lastTestedAt || null,
      lastTestStatus: input.lastTestStatus || null,
      lastTestError: input.lastTestError || null,
      updatedAt: now,
    })
    .returning();
  return created;
}
