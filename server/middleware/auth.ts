import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { eq } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import { adminAuditLogs, refreshTokens, users } from '../../src/db/schema.ts';

const JWT_SECRET =
  process.env.JWT_SECRET ||
  crypto.createHash('sha256').update(`aarini-jwt-${process.env.SQL_DB_NAME || 'local'}`).digest('hex');

const JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET ||
  crypto.createHash('sha256').update(`aarini-refresh-${process.env.SQL_DB_NAME || 'local'}`).digest('hex');

export const REFRESH_COOKIE_NAME = 'aarini_refresh_token';

export interface AuthUserPayload {
  id: number;
  email: string;
  fullName: string;
  role: string;
}

export interface AuthRequest extends Request {
  authUser?: AuthUserPayload;
}

export function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function signAccessToken(user: AuthUserPayload): string {
  return jwt.sign(
    { sub: String(user.id), email: user.email, fullName: user.fullName, role: user.role },
    JWT_SECRET,
    { expiresIn: '2h' }
  );
}

export function verifyAccessToken(token: string): AuthUserPayload | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as {
      sub: string;
      email: string;
      fullName: string;
      role: string;
    };
    return {
      id: Number(decoded.sub),
      email: decoded.email,
      fullName: decoded.fullName,
      role: decoded.role,
    };
  } catch {
    return null;
  }
}

function isSecureRequest(req?: Request): boolean {
  if (req) {
    const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
    return Boolean(req.secure || proto === 'https');
  }
  return Boolean(process.env.APP_URL?.startsWith('https://'));
}

export async function issueRefreshSession(
  res: Response,
  userId: number,
  req?: Request,
  rememberMe = false
): Promise<string> {
  const ttlMs = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  const rawToken = jwt.sign(
    { sub: String(userId), jti: crypto.randomUUID() },
    JWT_REFRESH_SECRET,
    { expiresIn: rememberMe ? '30d' : '24h' }
  );
  const expiresAt = new Date(Date.now() + ttlMs);
  await db.insert(refreshTokens).values({
    userId,
    tokenHash: hashToken(rawToken),
    expiresAt,
  });

  const isHttps = isSecureRequest(req);
  const maxAge = Math.floor(ttlMs / 1000);
  const cookieAttrs = [
    'Path=/',
    ...(rememberMe ? [`Max-Age=${maxAge}`] : []),
    isHttps ? 'Secure; SameSite=None; Partitioned' : 'SameSite=Lax',
  ];
  const refreshCookie = [
    `${REFRESH_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'HttpOnly',
    ...cookieAttrs,
  ].join('; ');
  const sessionFlagCookie = [
    'aarini_session=1',
    ...cookieAttrs,
  ].join('; ');
  res.setHeader('Set-Cookie', [refreshCookie, sessionFlagCookie]);
  return rawToken;
}

export function clearRefreshCookie(res: Response, req?: Request): void {
  const isHttps = isSecureRequest(req);
  const clearRefresh = [
    `${REFRESH_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    isHttps ? 'Secure; SameSite=None; Partitioned' : 'SameSite=Lax',
  ].join('; ');
  const clearFlag = [
    'aarini_session=',
    'Path=/',
    'Max-Age=0',
    isHttps ? 'Secure; SameSite=None; Partitioned' : 'SameSite=Lax',
  ].join('; ');
  res.setHeader('Set-Cookie', [clearRefresh, clearFlag]);
}

export async function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      const payload = verifyAccessToken(token);
      if (payload) {
        const [user] = await db.select().from(users).where(eq(users.id, payload.id)).limit(1);
        if (user && user.isActive) {
          req.authUser = {
            id: user.id,
            email: user.email,
            fullName: user.fullName,
            role: user.role,
          };
        }
      }
    } else if (req.query.previewDraft === '1' && req.cookies?.[REFRESH_COOKIE_NAME]) {
      const raw = String(req.cookies[REFRESH_COOKIE_NAME]);
      const decoded = jwt.verify(raw, JWT_REFRESH_SECRET) as { sub: string };
      const [user] = await db.select().from(users).where(eq(users.id, Number(decoded.sub))).limit(1);
      if (user && user.isActive && ['admin', 'super_admin', 'manager'].includes(user.role)) {
        req.authUser = {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
        };
      }
    }
  } catch {
    // Guest fallback
  }
  next();
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  await optionalAuth(req, res, () => {});
  if (!req.authUser) {
    return res.status(401).json({ success: false, error: 'Authentication required. Please sign in.' });
  }
  return next();
}

export async function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  await optionalAuth(req, res, () => {});
  if (!req.authUser) {
    return res.status(401).json({ success: false, error: 'Admin sign-in required.' });
  }
  if (!['admin', 'super_admin', 'manager'].includes(req.authUser.role)) {
    return res.status(403).json({ success: false, error: 'Admin privileges required.' });
  }
  return next();
}

export async function logAdminAudit(
  adminEmail: string,
  action: string,
  entityType: string,
  entityId?: string | number,
  details?: Record<string, unknown>
) {
  try {
    await db.insert(adminAuditLogs).values({
      adminEmail,
      action,
      entityType,
      entityId: entityId !== undefined ? String(entityId) : null,
      details: details || null,
    });
  } catch (err) {
    console.error('Audit log error:', err);
  }
}
