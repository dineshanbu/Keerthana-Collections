import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { and, count, desc, eq, gt, inArray, isNull } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import {
  addresses,
  emailOtpVerifications,
  notificationPreferences,
  otpVerifications,
  passwordResetTokens,
  products,
  refreshTokens,
  reviews,
  siteSettings,
  storefrontAnalyticsEvents,
  users,
} from '../../src/db/schema.ts';
import { firebaseAdminAuth } from '../../src/lib/firebase-admin.ts';
import {
  getIntegrationRecord,
  hashOtp,
  verifyUnsubscribeToken,
} from '../services/configCryptoService.ts';
import {
  getEffectiveSmtpConfig,
  queueTemplateEmail,
  sendSensitiveAuthEmail,
} from '../services/emailService.ts';
import { mediaUpload, saveMedia } from '../services/mediaService.ts';
import { notifyAdmin, notifyCustomer } from '../services/notificationService.ts';
import { normalizeIndianState } from '../utils/addressUtils.ts';
import {
  AuthRequest,
  clearRefreshCookie,
  hashToken,
  issueRefreshSession,
  logAdminAudit,
  REFRESH_COOKIE_NAME,
  requireAuth,
  signAccessToken,
} from '../middleware/auth.ts';

const router = Router();

function serializeUser(u: typeof users.$inferSelect) {
  return {
    id: u.id,
    email: u.email,
    fullName: u.fullName,
    phone: u.phone,
    dateOfBirth: u.dateOfBirth,
    gender: u.gender,
    avatarUrl: u.avatarUrl,
    role: u.role,
    loyaltyTier: u.loyaltyTier,
    rewardPoints: u.rewardPoints,
    isEmailVerified: u.isEmailVerified,
    authProvider: u.authProvider,
    createdAt: u.createdAt,
  };
}

function maskEmailAddress(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'*'.repeat(Math.max(2, Math.min(6, local.length - visible.length)))}@${domain}`;
}

function validateStrongPassword(password: string): string | null {
  if (password.length < 8) return 'Password must be at least 8 characters long.';
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must include at least one letter and one number.';
  }
  return null;
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

function parseCookie(header: string | undefined, name: string): string | null {
  if (!header) return null;
  const parts = header.split(';');
  for (const part of parts) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

// POST /api/v1/auth/register — Starts Email OTP Verification before activating account
router.post('/register', async (req, res) => {
  try {
    const fullName = String(req.body?.fullName || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const phone = String(req.body?.phone || '').trim() || null;
    const password = String(req.body?.password || '');

    if (fullName.length < 2) {
      return res.status(400).json({ success: false, error: 'Please enter your full name.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
    }
    const pwdErr = validateStrongPassword(password);
    if (pwdErr) {
      return res.status(400).json({ success: false, error: pwdErr });
    }

    const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (existing.length > 0 && existing[0].isEmailVerified) {
      return res
        .status(409)
        .json({ success: false, error: 'An account with this email already exists.' });
    }

    // Cooldown guard if user clicked twice quickly
    const [latestPending] = await db
      .select()
      .from(emailOtpVerifications)
      .where(and(eq(emailOtpVerifications.email, email), eq(emailOtpVerifications.purpose, 'registration'), isNull(emailOtpVerifications.verifiedAt)))
      .orderBy(desc(emailOtpVerifications.createdAt))
      .limit(1);

    if (latestPending && Date.now() - new Date(latestPending.lastSentAt).getTime() < 30_000) {
      const waitSec = Math.ceil((30_000 - (Date.now() - new Date(latestPending.lastSentAt).getTime())) / 1000);
      return res.status(429).json({
        success: false,
        error: `Please wait ${waitSec}s before requesting a new verification code.`,
        cooldownSeconds: waitSec,
      });
    }

    // Invalidate previous active OTPs for this registration email
    await db
      .update(emailOtpVerifications)
      .set({ verifiedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(emailOtpVerifications.email, email), eq(emailOtpVerifications.purpose, 'registration'), isNull(emailOtpVerifications.verifiedAt)));

    const passwordHash = await bcrypt.hash(password, 10);
    const otpCode = String(crypto.randomInt(100000, 999999));
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    const [otpRecord] = await db
      .insert(emailOtpVerifications)
      .values({
        purpose: 'registration',
        email,
        fullName,
        phone,
        passwordHash,
        otpHash: hashOtp('registration', email, otpCode),
        attempts: 0,
        resendCount: 0,
        lastSentAt: new Date(),
        expiresAt,
      })
      .returning();

    await sendSensitiveAuthEmail({
      recipient: email,
      templateKey: 'email_otp_verification',
      eventKey: `reg-otp-${otpRecord.id}`,
      vars: {
        customerName: fullName,
        otpCode,
        expiryMinutes: 10,
        brandName: 'Keerthana Collections',
      },
      fallbackSubject: 'Verify your Keerthana Collections account — Your 6-digit code',
      fallbackText: `Namaste ${fullName},\nYour Keerthana Collections verification code is {{otpCode}}. It expires in 10 minutes.`,
    });

    return res.status(201).json({
      success: true,
      requiresVerification: true,
      email,
      maskedEmail: maskEmailAddress(email),
      expiresInSeconds: 600,
      cooldownSeconds: 60,
      message: `A 6-digit verification code has been sent to ${maskEmailAddress(email)}.`,
    });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ success: false, error: 'Unable to start registration.' });
  }
});

// POST /api/v1/auth/resend-email-otp
router.post('/resend-email-otp', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const purpose = req.body?.purpose === 'password_reset' ? 'password_reset' : 'registration';
    if (!email) return res.status(400).json({ success: false, error: 'Email is required.' });

    const [latest] = await db
      .select()
      .from(emailOtpVerifications)
      .where(and(eq(emailOtpVerifications.email, email), eq(emailOtpVerifications.purpose, purpose), isNull(emailOtpVerifications.verifiedAt)))
      .orderBy(desc(emailOtpVerifications.createdAt))
      .limit(1);

    if (!latest) {
      return res.status(400).json({ success: false, error: 'No pending verification found. Please submit the form again.' });
    }

    const elapsedMs = Date.now() - new Date(latest.lastSentAt).getTime();
    if (elapsedMs < 60_000) {
      const waitSec = Math.ceil((60_000 - elapsedMs) / 1000);
      return res.status(429).json({
        success: false,
        error: `Please wait ${waitSec} seconds before resending OTP.`,
        cooldownSeconds: waitSec,
      });
    }
    if (latest.resendCount >= 5) {
      return res.status(429).json({
        success: false,
        error: 'Resend limit reached for this session. Please restart registration after a few minutes.',
      });
    }

    const otpCode = String(crypto.randomInt(100000, 999999));
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 10 * 60 * 1000);

    await db
      .update(emailOtpVerifications)
      .set({
        otpHash: hashOtp(purpose, email, otpCode),
        attempts: 0,
        resendCount: latest.resendCount + 1,
        lastSentAt: now,
        expiresAt,
        updatedAt: now,
      })
      .where(eq(emailOtpVerifications.id, latest.id));

    await sendSensitiveAuthEmail({
      recipient: email,
      templateKey: purpose === 'password_reset' ? 'password_reset' : 'email_otp_verification',
      eventKey: `resend-${purpose}-${latest.id}-${latest.resendCount + 1}`,
      vars: {
        customerName: latest.fullName || 'Customer',
        otpCode,
        resetOtp: otpCode,
        resetUrl: `${process.env.APP_URL || 'http://localhost:5000'}/reset-password`,
        expiryMinutes: 10,
        brandName: 'Keerthana Collections',
      },
      fallbackSubject: 'Your new Keerthana Collections verification code',
      fallbackText: `Your new 6-digit verification code is {{otpCode}}. Valid for 10 minutes.`,
    });

    return res.json({
      success: true,
      maskedEmail: maskEmailAddress(email),
      expiresInSeconds: 600,
      cooldownSeconds: 60,
      message: `A fresh 6-digit verification code has been sent to ${maskEmailAddress(email)}.`,
    });
  } catch (err) {
    console.error('Resend email OTP error:', err);
    return res.status(500).json({ success: false, error: 'Unable to resend verification code.' });
  }
});

// POST /api/v1/auth/verify-email-otp
router.post('/verify-email-otp', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const otp = String(req.body?.otp || '').replace(/\s+/g, '').trim();

    if (!email || !/^\d{6}$/.test(otp)) {
      return res.status(400).json({ success: false, error: 'Enter your 6-digit verification code.' });
    }

    const [record] = await db
      .select()
      .from(emailOtpVerifications)
      .where(
        and(
          eq(emailOtpVerifications.email, email),
          eq(emailOtpVerifications.purpose, 'registration'),
          isNull(emailOtpVerifications.verifiedAt)
        )
      )
      .orderBy(desc(emailOtpVerifications.createdAt))
      .limit(1);

    if (!record) {
      return res.status(400).json({ success: false, error: 'No active verification session found. Please register again.' });
    }
    if (record.expiresAt <= new Date()) {
      return res.status(400).json({ success: false, error: 'This OTP has expired. Click Resend OTP to get a new code.' });
    }
    if (record.attempts >= 5) {
      return res.status(429).json({ success: false, error: 'Too many invalid OTP attempts. Request a new code.' });
    }

    const expectedHash = hashOtp('registration', email, otp);
    if (!timingSafeHexEqual(record.otpHash, expectedHash)) {
      await db
        .update(emailOtpVerifications)
        .set({ attempts: record.attempts + 1, updatedAt: new Date() })
        .where(eq(emailOtpVerifications.id, record.id));
      const remaining = Math.max(0, 4 - record.attempts);
      return res.status(400).json({
        success: false,
        error: remaining > 0 ? `Invalid verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.` : 'Invalid code. Maximum attempts reached.',
      });
    }

    await db
      .update(emailOtpVerifications)
      .set({ verifiedAt: new Date(), updatedAt: new Date() })
      .where(eq(emailOtpVerifications.id, record.id));

    const existingUsers = await db.select().from(users).where(eq(users.email, email)).limit(1);
    let activatedUser: typeof users.$inferSelect;
    if (existingUsers.length > 0) {
      const existing = existingUsers[0];
      if (existing.isEmailVerified) {
        return res.status(409).json({ success: false, error: 'This account is already verified. Please sign in.' });
      }
      const [updated] = await db
        .update(users)
        .set({
          fullName: record.fullName || existing.fullName,
          phone: record.phone ?? existing.phone,
          passwordHash: record.passwordHash || existing.passwordHash,
          isEmailVerified: true,
          authProvider: 'email',
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing.id))
        .returning();
      activatedUser = updated;
    } else {
      const [created] = await db
        .insert(users)
        .values({
          email,
          passwordHash: record.passwordHash,
          fullName: record.fullName || email.split('@')[0],
          phone: record.phone,
          role: 'customer',
          loyaltyTier: 'Bronze',
          rewardPoints: 100,
          isEmailVerified: true,
          authProvider: 'email',
        })
        .returning();
      activatedUser = created;
    }

    const smtpCfg = await getEffectiveSmtpConfig().catch(() => null);
    await db
      .insert(notificationPreferences)
      .values({
        userId: activatedUser.id,
        newsletters: smtpCfg?.defaultPromoOptIn ?? false,
      })
      .onConflictDoNothing({ target: notificationPreferences.userId });

    const accessToken = signAccessToken({
      id: activatedUser.id,
      email: activatedUser.email,
      fullName: activatedUser.fullName,
      role: activatedUser.role,
    });
    await issueRefreshSession(res, activatedUser.id, req, Boolean(req.body?.rememberMe));

    const appUrl = process.env.APP_URL || 'http://localhost:5000';
    await queueTemplateEmail({
      recipient: activatedUser.email,
      userId: activatedUser.id,
      eventRuleKey: 'account_verified_welcome',
      templateKey: 'welcome_email',
      category: 'transactional',
      eventKey: `welcome-${activatedUser.id}`,
      vars: {
        customerName: activatedUser.fullName,
        exploreUrl: `${appUrl}/sarees`,
        rewardPoints: activatedUser.rewardPoints || 100,
        brandName: 'Keerthana Collections',
      },
      fallbackSubject: 'Welcome to Keerthana Collections',
      fallbackText: `Hello ${activatedUser.fullName},\nYour Keerthana Collections account is verified and ready.`,
    }).catch(() => {});

    await notifyCustomer({
      userId: activatedUser.id,
      eventType: 'account_created',
      category: 'account_updates',
      priority: 'normal',
      title: 'Welcome to Keerthana Collections',
      message: `Namaste ${activatedUser.fullName}! Your email is verified and your Keerthana Collections account is ready with 100 welcome reward points.`,
      ctaLabel: 'Explore Sarees',
      destinationUrl: '/sarees',
      dedupKey: `account_created:${activatedUser.id}`,
      bypassPreference: true,
    }).catch(() => {});

    await notifyAdmin({
      eventType: 'new_customer_registered',
      category: 'account_updates',
      title: 'New Customer Registered',
      message: `${activatedUser.fullName} (${activatedUser.email}) completed email OTP verification.`,
      destinationUrl: '/admin',
      dedupKey: `admin:new_customer:${activatedUser.id}`,
    }).catch(() => {});

    return res.json({ success: true, accessToken, user: serializeUser(activatedUser) });
  } catch (err) {
    console.error('Verify email OTP error:', err);
    return res.status(500).json({ success: false, error: 'Unable to verify OTP code.' });
  }
});

// POST /api/v1/auth/login
router.post('/login', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'Email and password are required.' });
    }

    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!user || !user.passwordHash) {
      return res.status(401).json({ success: false, error: 'Invalid email or password.' });
    }
    if (!user.isActive) {
      return res.status(403).json({ success: false, error: 'This account is inactive.' });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ success: false, error: 'Invalid email or password.' });
    }

    if (!user.isActive) return res.status(403).json({ success: false, error: 'This account is inactive.' });
    const accessToken = signAccessToken({
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    });
    await issueRefreshSession(res, user.id, req, Boolean(req.body?.rememberMe));
    const analyticsSession = String(req.headers['x-analytics-session'] || '').slice(0, 100);
    if (analyticsSession) {
      await db.insert(storefrontAnalyticsEvents).values({
        sessionId: analyticsSession, userId: user.id, eventType: 'login', path: '/login',
      }).catch(() => {});
    }

    return res.json({ success: true, accessToken, user: serializeUser(user) });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ success: false, error: 'Unable to sign in.' });
  }
});

let cachedGoogleCerts: { keys: any[]; expiresAt: number } | null = null;

async function getGoogleAuthRuntimeConfig(): Promise<{
  enabled: boolean;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  configured: boolean;
}> {
  const integration = await getIntegrationRecord('google_auth').catch(() => null);
  const integrationClientId = String(integration?.config?.clientId || '').trim();
  const integrationClientSecret = String(integration?.secrets?.clientSecret || '').trim();
  const integrationRedirectUri = String(integration?.config?.redirectUri || '').trim();
  if (integration && integration.row) {
    const enabled = Boolean(integration.isEnabled);
    return {
      enabled,
      clientId: enabled ? integrationClientId : '',
      clientSecret: enabled ? integrationClientSecret : '',
      redirectUri: integrationRedirectUri,
      configured: Boolean(integrationClientId),
    };
  }
  const envId = String(process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || '').trim();
  if (envId) {
    return {
      enabled: true,
      clientId: envId,
      clientSecret: String(process.env.GOOGLE_CLIENT_SECRET || '').trim(),
      redirectUri: '',
      configured: true,
    };
  }
  const [row] = await db
    .select()
    .from(siteSettings)
    .where(eq(siteSettings.settingKey, 'general'))
    .limit(1);
  const val = (row?.settingValue as Record<string, unknown>) || {};
  const legacyId = String(val.googleClientId || '').trim();
  return {
    enabled: Boolean(legacyId),
    clientId: legacyId,
    clientSecret: '',
    redirectUri: '',
    configured: Boolean(legacyId),
  };
}

async function getGoogleJwks(): Promise<any[]> {
  if (cachedGoogleCerts && Date.now() < cachedGoogleCerts.expiresAt) {
    return cachedGoogleCerts.keys;
  }
  const resp = await fetch('https://www.googleapis.com/oauth2/v3/certs');
  if (!resp.ok) throw new Error('Unable to fetch Google signing keys.');
  const body = (await resp.json()) as { keys?: any[] };
  const keys = Array.isArray(body.keys) ? body.keys : [];
  cachedGoogleCerts = { keys, expiresAt: Date.now() + 60 * 60 * 1000 };
  return keys;
}

async function verifyGoogleIdentityToken(idToken: string, expectedClientId: string) {
  const parts = idToken.split('.');
  if (parts.length !== 3) throw new Error('Malformed Google ID token.');
  const [rawHeader, rawPayload, rawSig] = parts;
  const header = JSON.parse(Buffer.from(rawHeader, 'base64url').toString('utf8'));
  const payload = JSON.parse(Buffer.from(rawPayload, 'base64url').toString('utf8'));

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported Google ID token algorithm.');
  }

  const keys = await getGoogleJwks();
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) throw new Error('Google signing key not found.');

  const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  const isValid = crypto.verify(
    'RSA-SHA256',
    Buffer.from(`${rawHeader}.${rawPayload}`),
    publicKey,
    Buffer.from(rawSig, 'base64url')
  );
  if (!isValid) throw new Error('Invalid Google ID token signature.');

  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.exp || Number(payload.exp) < nowSec) {
    throw new Error('Google ID token expired.');
  }
  if (!['https://accounts.google.com', 'accounts.google.com'].includes(String(payload.iss || ''))) {
    throw new Error('Invalid Google token issuer.');
  }
  if (String(payload.aud || '') !== expectedClientId) {
    throw new Error('Google token audience mismatch.');
  }
  return payload as {
    sub: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  };
}

// GET /api/v1/auth/google-config (never leaks clientSecret)
router.get('/google-config', async (_req, res) => {
  try {
    const cfg = await getGoogleAuthRuntimeConfig();
    return res.json({
      success: true,
      enabled: cfg.enabled,
      configured: cfg.configured || Boolean(firebaseAdminAuth),
      firebaseConfigured: Boolean(firebaseAdminAuth),
      googleClientId: cfg.enabled && cfg.clientId ? cfg.clientId : null,
      oauthCodeFlowReady: Boolean(cfg.enabled && cfg.clientId && cfg.clientSecret),
      redirectUri: cfg.redirectUri || null,
    });
  } catch {
    return res.json({
      success: true,
      enabled: false,
      configured: Boolean(firebaseAdminAuth),
      firebaseConfigured: Boolean(firebaseAdminAuth),
      googleClientId: null,
      oauthCodeFlowReady: false,
      redirectUri: null,
    });
  }
});

async function finalizeGoogleUserSession(
  req: any,
  res: any,
  profile: {
    uid: string;
    email: string;
    emailVerified: boolean;
    name: string;
    phone?: string | null;
    picture: string | null;
  }
) {
  const { uid, email, emailVerified, name, phone, picture } = profile;
  if (!email || !emailVerified) {
    return res.status(400).json({ success: false, error: 'Google account has no verified email.' });
  }

  let [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  let isNewCustomer = false;

  if (!user) {
    isNewCustomer = true;
    const [created] = await db
      .insert(users)
      .values({
        uid: uid || null,
        googleSub: uid || null,
        email,
        fullName: name || email.split('@')[0],
        phone: phone ? String(phone).trim() : null,
        avatarUrl: picture,
        role: 'customer',
        authProvider: 'google',
        loyaltyTier: 'Bronze',
        rewardPoints: 100,
        isEmailVerified: true,
      })
      .returning();
    user = created;
    await db
      .insert(notificationPreferences)
      .values({ userId: user.id })
      .onConflictDoNothing({ target: notificationPreferences.userId });
  } else {
    // Google can authenticate an existing admin only when the verified Google email
    // exactly matches that pre-provisioned account. It never assigns or upgrades roles.
    const isExistingAdmin = ['admin', 'super_admin', 'manager'].includes(user.role);
    if (user.googleSub && uid && user.googleSub !== uid) {
      return res.status(409).json({
        success: false,
        error: 'This Google account is not linked to this profile. Sign in with your existing credentials or contact an administrator.',
      });
    }
    // For customer accounts, prevent silently linking a password account without prior verification.
    if (!isExistingAdmin && user.passwordHash && user.authProvider === 'email' && (!user.googleSub || user.googleSub !== uid)) {
      return res.status(409).json({
        success: false,
        error: 'An account with this email already exists with password login. Please sign in with your password.',
      });
    }

    const updates: Partial<typeof users.$inferInsert> = {};
    if (!user.googleSub && uid) updates.googleSub = uid;
    if (!user.uid && uid) updates.uid = uid;
    if (name && (!user.fullName || user.fullName === email.split('@')[0])) updates.fullName = name;
    if (phone && !user.phone) updates.phone = String(phone).trim();
    // Refresh a Google-hosted photo from the verified account, but preserve uploaded photos.
    if (picture && (!user.avatarUrl || user.avatarUrl.includes('googleusercontent.com'))) updates.avatarUrl = picture;
    if (!user.isEmailVerified) updates.isEmailVerified = true;
    if (Object.keys(updates).length > 0) {
      updates.updatedAt = new Date();
      const [updated] = await db.update(users).set(updates).where(eq(users.id, user.id)).returning();
      if (updated) user = updated;
    }
    if (isExistingAdmin) {
      await logAdminAudit(user.email, 'ADMIN_GOOGLE_SIGN_IN', 'auth', user.id);
    }
  }

  if (!user.isActive) return res.status(403).json({ success: false, error: 'This account is inactive.' });
  const accessToken = signAccessToken({
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
  });
  await issueRefreshSession(res, user.id, req, Boolean(req.body?.rememberMe));

  if (isNewCustomer) {
    const appUrl = process.env.APP_URL || 'http://localhost:5000';
    await queueTemplateEmail({
      recipient: user.email,
      userId: user.id,
      eventRuleKey: 'account_verified_welcome',
      templateKey: 'welcome_email',
      category: 'transactional',
      eventKey: `welcome-${user.id}`,
      vars: {
        customerName: user.fullName,
        exploreUrl: `${appUrl}/sarees`,
        rewardPoints: user.rewardPoints || 100,
        brandName: 'Keerthana Collections',
      },
      fallbackSubject: 'Welcome to Keerthana Collections',
      fallbackText: `Hello ${user.fullName},\nYour Keerthana Collections account is ready.`,
    }).catch(() => {});
    await notifyCustomer({
      userId: user.id,
      eventType: 'account_created',
      category: 'account_updates',
      title: 'Welcome to Keerthana Collections',
      message: `Namaste ${user.fullName}! Your Google account is connected with 100 welcome reward points.`,
      ctaLabel: 'Explore Sarees',
      destinationUrl: '/sarees',
      dedupKey: `account_created:${user.id}`,
      bypassPreference: true,
    }).catch(() => {});
    await notifyAdmin({
      eventType: 'new_customer_registered',
      category: 'account_updates',
      title: 'New Customer via Google',
      message: `${user.fullName} (${user.email}) joined Keerthana Collections via Google Sign-In.`,
      destinationUrl: '/admin',
      dedupKey: `admin:new_customer:${user.id}`,
    }).catch(() => {});
  }

  return res.json({ success: true, accessToken, user: serializeUser(user) });
}

// POST /api/v1/auth/google/code — Standard OAuth2 Authorization Code exchange (reliable, no FedCM gsi/transform hang)
router.post('/google/code', async (req, res) => {
  try {
    const code = String(req.body?.code || '').trim();
    const redirectUri = String(req.body?.redirectUri || '').trim();
    if (!code || !redirectUri) {
      return res.status(400).json({ success: false, error: 'Google authorization code and redirectUri are required.' });
    }

    const googleCfg = await getGoogleAuthRuntimeConfig();
    if (!googleCfg.enabled || !googleCfg.clientId || !googleCfg.clientSecret) {
      return res.status(403).json({
        success: false,
        error: 'Google OAuth Client ID and Client Secret must be configured and enabled in Admin Authentication Settings.',
      });
    }

    const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: googleCfg.clientId,
        client_secret: googleCfg.clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }).toString(),
    });

    const tokenBody = (await tokenResp.json().catch(() => ({}))) as {
      id_token?: string;
      access_token?: string;
      error?: string;
      error_description?: string;
    };

    if (!tokenResp.ok || !tokenBody.id_token) {
      return res.status(401).json({
        success: false,
        error: tokenBody.error_description || tokenBody.error || 'Could not exchange Google authorization code.',
      });
    }

    const payload = await verifyGoogleIdentityToken(tokenBody.id_token, googleCfg.clientId);
    let uid = String(payload.sub || '');
    let email = String(payload.email || '').toLowerCase();
    let emailVerified = Boolean(payload.email_verified);
    let name = String(payload.name || '');
    let picture: string | null = payload.picture || null;
    // Google sign-in only needs basic identity scopes. Phone numbers are collected
    // separately in the account profile, so avoid requesting Google People API access.
    const phone: string | null = null;

    return await finalizeGoogleUserSession(req, res, {
      uid,
      email,
      emailVerified,
      name,
      phone,
      picture,
    });
  } catch (err: any) {
    console.error('Google OAuth code error:', err);
    return res.status(401).json({ success: false, error: err?.message || 'Google sign-in verification failed.' });
  }
});

// POST /api/v1/auth/google
router.post('/google', async (req, res) => {
  try {
    const idToken = String(req.body?.idToken || req.body?.credential || '').trim();
    if (!idToken) {
      return res.status(400).json({ success: false, error: 'Google token is required.' });
    }

    const googleCfg = await getGoogleAuthRuntimeConfig();
    if (!googleCfg.enabled && !firebaseAdminAuth) {
      return res.status(403).json({
        success: false,
        error: 'Google Sign-In is disabled or not configured by the store administrator.',
      });
    }

    let uid = '';
    let email = '';
    let emailVerified = false;
    let name = '';
    let picture: string | null = null;

    if (req.body?.provider === 'gis' || (!firebaseAdminAuth && googleCfg.clientId)) {
      if (!googleCfg.enabled || !googleCfg.clientId) {
        return res.status(400).json({
          success: false,
          error: 'Google Sign-In Client ID is not configured or disabled.',
        });
      }
      const payload = await verifyGoogleIdentityToken(idToken, googleCfg.clientId);
      uid = String(payload.sub || '');
      email = String(payload.email || '').toLowerCase();
      emailVerified = Boolean(payload.email_verified);
      name = String(payload.name || '');
      picture = payload.picture || null;
    } else if (firebaseAdminAuth) {
      const decoded = await firebaseAdminAuth.verifyIdToken(idToken);
      if (decoded.firebase?.sign_in_provider !== 'google.com') {
        return res.status(400).json({ success: false, error: 'Invalid Google sign-in provider.' });
      }
      uid = decoded.uid;
      email = String(decoded.email || '').toLowerCase();
      emailVerified = Boolean(decoded.email_verified);
      name = String(decoded.name || '');
      picture = decoded.picture || null;
    } else {
      return res.status(400).json({
        success: false,
        error: 'Google Sign-In is not configured yet. Configure it in Admin Authentication Settings.',
      });
    }

    return await finalizeGoogleUserSession(req, res, {
      uid,
      email,
      emailVerified,
      name,
      picture,
    });
  } catch (err) {
    console.error('Google auth error:', err);
    return res.status(401).json({ success: false, error: 'Google sign-in verification failed.' });
  }
});

function isMobileOtpServiceConfigured(): boolean {
  return Boolean(String(process.env.SMS_PROVIDER_API_KEY || '').trim());
}

function normalizePhoneWithCountry(rawPhone: unknown, rawCountryCode: unknown): string {
  const digits = String(rawPhone || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (String(rawPhone || '').trim().startsWith('+')) {
    return `+${digits}`;
  }
  const ccDigits = String(rawCountryCode || '+91').replace(/[^\d]/g, '') || '91';
  if (digits.length === 10) return `+${ccDigits}${digits}`;
  return `+${digits}`;
}

// GET /api/v1/auth/otp-config
router.get('/otp-config', (_req, res) => {
  const configured = isMobileOtpServiceConfigured();
  return res.json({
    success: true,
    enabled: configured,
    configured,
    defaultCountryCode: '+91',
  });
});

// POST /api/v1/auth/otp/request
router.post('/otp/request', async (req, res) => {
  try {
    const configured = isMobileOtpServiceConfigured();
    if (!configured && process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Mobile OTP sign-in is currently unavailable. Please sign in with email or Google.',
      });
    }

    const phone = normalizePhoneWithCountry(req.body?.phone, req.body?.countryCode);
    const digitsOnly = phone.replace(/[^\d]/g, '');
    if (digitsOnly.length < 10 || digitsOnly.length > 15) {
      return res.status(400).json({ success: false, error: 'Enter a valid 10-digit mobile number.' });
    }

    const windowStart = new Date(Date.now() - 30 * 60 * 1000);
    const recentOtps = await db
      .select()
      .from(otpVerifications)
      .where(and(eq(otpVerifications.phone, phone), gt(otpVerifications.createdAt, windowStart)))
      .orderBy(desc(otpVerifications.createdAt));

    if (recentOtps[0]) {
      const elapsedMs = Date.now() - new Date(recentOtps[0].createdAt).getTime();
      if (elapsedMs < 60_000) {
        const waitSec = Math.ceil((60_000 - elapsedMs) / 1000);
        return res.status(429).json({
          success: false,
          error: `Please wait ${waitSec} seconds before requesting another OTP.`,
          cooldownSeconds: waitSec,
        });
      }
    }
    if (recentOtps.length >= 5) {
      return res.status(429).json({
        success: false,
        error: 'Too many OTP requests. Please try again after 30 minutes.',
      });
    }

    const code = String(crypto.randomInt(100000, 999999));
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    await db.insert(otpVerifications).values({
      phone,
      otpHash: hashToken(code),
      expiresAt,
    });

    return res.json({
      success: true,
      maskedPhone: `${phone.slice(0, 3)}••••${phone.slice(-4)}`,
      expiresInSeconds: 600,
      cooldownSeconds: 60,
      message: configured
        ? 'Verification OTP sent to your mobile number.'
        : 'Test-mode OTP generated (valid for 10 minutes).',
    });
  } catch (err) {
    console.error('OTP request error:', err);
    return res.status(500).json({ success: false, error: 'Unable to send OTP.' });
  }
});

// POST /api/v1/auth/otp/verify
router.post('/otp/verify', async (req, res) => {
  try {
    const phone = normalizePhoneWithCountry(req.body?.phone, req.body?.countryCode);
    const otp = String(req.body?.otp || '').replace(/\s+/g, '').trim();
    const fullName = String(req.body?.fullName || '').trim();
    if (!phone || !/^\d{6}$/.test(otp)) {
      return res.status(400).json({ success: false, error: 'Enter your 6-digit OTP code.' });
    }

    const [record] = await db
      .select()
      .from(otpVerifications)
      .where(
        and(
          eq(otpVerifications.phone, phone),
          isNull(otpVerifications.verifiedAt),
          gt(otpVerifications.expiresAt, new Date())
        )
      )
      .orderBy(desc(otpVerifications.createdAt))
      .limit(1);

    if (!record) {
      return res.status(400).json({ success: false, error: 'OTP expired or not found. Request a new code.' });
    }
    if (record.attempts >= 5) {
      return res.status(429).json({ success: false, error: 'Too many invalid attempts. Request a new OTP.' });
    }
    if (record.otpHash !== hashToken(otp)) {
      await db
        .update(otpVerifications)
        .set({ attempts: record.attempts + 1 })
        .where(eq(otpVerifications.id, record.id));
      return res.status(400).json({ success: false, error: 'Invalid OTP code.' });
    }

    await db
      .update(otpVerifications)
      .set({ verifiedAt: new Date() })
      .where(eq(otpVerifications.id, record.id));

    let [user] = await db.select().from(users).where(eq(users.phone, phone)).limit(1);
    if (!user) {
      const cleanDigits = phone.replace(/[^0-9]/g, '');
      const fallbackEmail = `guest.${cleanDigits}@keerthanacollections.in`;
      [user] = await db.select().from(users).where(eq(users.email, fallbackEmail)).limit(1);
      if (!user) {
        const [created] = await db
          .insert(users)
          .values({
            email: fallbackEmail,
            fullName: fullName || `Keerthana Customer ${cleanDigits.slice(-4)}`,
            phone,
            role: 'customer',
            loyaltyTier: 'Bronze',
          })
          .returning();
        user = created;
        await db
          .insert(notificationPreferences)
          .values({ userId: user.id })
          .onConflictDoNothing({ target: notificationPreferences.userId });
      }
    }

    if (!user.isActive) return res.status(403).json({ success: false, error: 'This account is inactive.' });
    const accessToken = signAccessToken({
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    });
    await issueRefreshSession(res, user.id, req, Boolean(req.body?.rememberMe));

    return res.json({ success: true, accessToken, user: serializeUser(user) });
  } catch (err) {
    console.error('OTP verify error:', err);
    return res.status(500).json({ success: false, error: 'OTP verification failed.' });
  }
});

// POST /api/v1/auth/forgot-password — Generic response, no email enumeration or plaintext tokens
router.post('/forgot-password', async (req, res) => {
  const genericMsg = 'If an account matches this email, password reset instructions have been sent.';
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      return res.json({ success: true, message: genericMsg });
    }
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!user || !user.isActive) {
      return res.json({ success: true, message: genericMsg });
    }

    const rawToken = crypto.randomBytes(24).toString('hex');
    const resetOtp = String(crypto.randomInt(100000, 999999));
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

    await db.insert(passwordResetTokens).values({
      userId: user.id,
      tokenHash: hashToken(rawToken),
      expiresAt,
    });

    await db
      .update(emailOtpVerifications)
      .set({ verifiedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(emailOtpVerifications.email, email), eq(emailOtpVerifications.purpose, 'password_reset'), isNull(emailOtpVerifications.verifiedAt)));

    await db.insert(emailOtpVerifications).values({
      purpose: 'password_reset',
      email,
      fullName: user.fullName,
      otpHash: hashOtp('password_reset', email, resetOtp),
      expiresAt,
    });

    const appUrl = process.env.APP_URL || 'http://localhost:5000';
    await sendSensitiveAuthEmail({
      recipient: user.email,
      userId: user.id,
      templateKey: 'password_reset',
      eventKey: `password-reset-${hashToken(rawToken)}`,
      vars: {
        customerName: user.fullName,
        resetOtp,
        resetUrl: `${appUrl}/reset-password?token=${encodeURIComponent(rawToken)}&email=${encodeURIComponent(user.email)}`,
        expiryMinutes: 30,
        brandName: 'Keerthana Collections',
      },
      fallbackSubject: 'Reset your Keerthana Collections password',
      fallbackText: `Use reset code {{resetOtp}} or visit {{resetUrl}} within 30 minutes.`,
    });

    return res.json({ success: true, message: genericMsg });
  } catch (err) {
    console.error('Forgot password error:', err);
    return res.status(500).json({ success: false, error: 'Unable to process request.' });
  }
});

// POST /api/v1/auth/reset-password — Supports secure link token OR email + 6-digit reset OTP, revokes existing sessions
router.post('/reset-password', async (req, res) => {
  try {
    const token = String(req.body?.token || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const otp = String(req.body?.otp || '').replace(/\s+/g, '').trim();
    const newPassword = String(req.body?.newPassword || '');

    const pwdErr = validateStrongPassword(newPassword);
    if (pwdErr) {
      return res.status(400).json({ success: false, error: pwdErr });
    }

    let targetUserId: number | null = null;
    let resetTokenId: number | null = null;
    let otpRowId: number | null = null;

    if (token) {
      const [rec] = await db
        .select()
        .from(passwordResetTokens)
        .where(
          and(
            eq(passwordResetTokens.tokenHash, hashToken(token)),
            isNull(passwordResetTokens.usedAt),
            gt(passwordResetTokens.expiresAt, new Date())
          )
        )
        .limit(1);
      if (!rec) {
        return res.status(400).json({ success: false, error: 'Reset link or token is invalid or expired.' });
      }
      targetUserId = rec.userId;
      resetTokenId = rec.id;
    } else if (email && /^\d{6}$/.test(otp)) {
      const [otpRec] = await db
        .select()
        .from(emailOtpVerifications)
        .where(
          and(
            eq(emailOtpVerifications.email, email),
            eq(emailOtpVerifications.purpose, 'password_reset'),
            isNull(emailOtpVerifications.verifiedAt)
          )
        )
        .orderBy(desc(emailOtpVerifications.createdAt))
        .limit(1);

      if (!otpRec || otpRec.expiresAt <= new Date()) {
        return res.status(400).json({ success: false, error: 'Reset verification code is invalid or expired.' });
      }
      if (otpRec.attempts >= 5) {
        return res.status(429).json({ success: false, error: 'Too many invalid attempts. Request a new password reset.' });
      }
      if (!timingSafeHexEqual(otpRec.otpHash, hashOtp('password_reset', email, otp))) {
        await db
          .update(emailOtpVerifications)
          .set({ attempts: otpRec.attempts + 1, updatedAt: new Date() })
          .where(eq(emailOtpVerifications.id, otpRec.id));
        return res.status(400).json({ success: false, error: 'Invalid verification code.' });
      }
      const [userRow] = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (!userRow) {
        return res.status(400).json({ success: false, error: 'Unable to reset password for this email.' });
      }
      targetUserId = userRow.id;
      otpRowId = otpRec.id;
    } else {
      return res.status(400).json({ success: false, error: 'Provide a valid reset token or email + 6-digit verification code.' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    const now = new Date();
    const [updatedUser] = await db
      .update(users)
      .set({ passwordHash, passwordChangedAt: now, isEmailVerified: true, updatedAt: now })
      .where(eq(users.id, targetUserId))
      .returning();

    if (resetTokenId) {
      await db.update(passwordResetTokens).set({ usedAt: now }).where(eq(passwordResetTokens.id, resetTokenId));
    }
    if (otpRowId) {
      await db.update(emailOtpVerifications).set({ verifiedAt: now, updatedAt: now }).where(eq(emailOtpVerifications.id, otpRowId));
    }
    // Invalidate all remaining reset tokens & active refresh sessions for this user
    await db
      .update(passwordResetTokens)
      .set({ usedAt: now })
      .where(and(eq(passwordResetTokens.userId, targetUserId), isNull(passwordResetTokens.usedAt)));
    await db
      .update(refreshTokens)
      .set({ revokedAt: now })
      .where(and(eq(refreshTokens.userId, targetUserId), isNull(refreshTokens.revokedAt)));
    clearRefreshCookie(res);

    if (updatedUser) {
      await notifyCustomer({
        userId: updatedUser.id,
        eventType: 'password_changed',
        category: 'account_updates',
        priority: 'high',
        title: 'Password Updated',
        message: 'Your Keerthana Collections account password was changed successfully. If this was not you, contact support immediately.',
        destinationUrl: '/account/profile',
        dedupKey: `pwd-changed-${updatedUser.id}-${now.getTime()}`,
        bypassPreference: true,
      }).catch(() => {});

      await queueTemplateEmail({
        recipient: updatedUser.email,
        userId: updatedUser.id,
        eventRuleKey: 'password_changed_confirmation',
        templateKey: 'password_reset',
        category: 'transactional',
        eventKey: `pwd-changed-email-${updatedUser.id}-${now.getTime()}`,
        vars: {
          customerName: updatedUser.fullName,
          resetOtp: 'COMPLETED',
          resetUrl: `${process.env.APP_URL || 'http://localhost:5000'}/login`,
          expiryMinutes: 0,
          brandName: 'Keerthana Collections',
        },
        fallbackSubject: 'Security Notice: Your Keerthana Collections password was changed',
        fallbackText: `Namaste ${updatedUser.fullName}, your Keerthana Collections password was just updated. Existing sessions were signed out for your protection.`,
      }).catch(() => {});
    }

    return res.json({ success: true, message: 'Password updated successfully. Please sign in with your new password.' });
  } catch (err) {
    console.error('Reset password error:', err);
    return res.status(500).json({ success: false, error: 'Failed to reset password.' });
  }
});

// Signed one-click Promotional Unsubscribe (works logged-out safely)
router.get('/unsubscribe', async (req, res) => {
  const token = String(req.query.token || '').trim();
  const parsed = verifyUnsubscribeToken(token);
  if (!parsed) {
    return res.status(400).json({ success: false, error: 'Invalid or expired unsubscribe token.' });
  }
  const [user] = await db.select().from(users).where(eq(users.id, parsed.uid)).limit(1);
  if (!user || user.email.toLowerCase() !== parsed.email) {
    return res.status(404).json({ success: false, error: 'Account not found for unsubscribe link.' });
  }
  await db
    .insert(notificationPreferences)
    .values({ userId: user.id, newsletters: false, exclusiveOffers: false, newCollections: false })
    .onConflictDoUpdate({
      target: notificationPreferences.userId,
      set: { newsletters: false, exclusiveOffers: false, newCollections: false },
    });
  return res.json({
    success: true,
    email: maskEmailAddress(user.email),
    message: 'You have been unsubscribed from Keerthana Collections promotional emails. Transactional order & security emails remain active.',
  });
});

router.post('/unsubscribe', async (req, res) => {
  const token = String(req.body?.token || req.query?.token || '').trim();
  const parsed = verifyUnsubscribeToken(token);
  if (!parsed) {
    return res.status(400).json({ success: false, error: 'Invalid or expired unsubscribe token.' });
  }
  await db
    .insert(notificationPreferences)
    .values({ userId: parsed.uid, newsletters: false, exclusiveOffers: false, newCollections: false })
    .onConflictDoUpdate({
      target: notificationPreferences.userId,
      set: { newsletters: false, exclusiveOffers: false, newCollections: false },
    });
  return res.json({
    success: true,
    email: maskEmailAddress(parsed.email),
    message: 'Promotional emails unsubscribed successfully.',
  });
});

// POST /api/v1/auth/refresh
router.post('/refresh', async (req, res) => {
  try {
    const rawToken = parseCookie(req.headers.cookie, REFRESH_COOKIE_NAME);
    if (!rawToken) {
      return res.status(401).json({ success: false, error: 'No active session.' });
    }
    const [rec] = await db
      .select()
      .from(refreshTokens)
      .where(
        and(
          eq(refreshTokens.tokenHash, hashToken(rawToken)),
          isNull(refreshTokens.revokedAt),
          gt(refreshTokens.expiresAt, new Date())
        )
      )
      .limit(1);

    if (!rec) {
      clearRefreshCookie(res);
      return res.status(401).json({ success: false, error: 'Session expired.' });
    }

    const [user] = await db.select().from(users).where(eq(users.id, rec.userId)).limit(1);
    if (!user || !user.isActive) {
      clearRefreshCookie(res);
      return res.status(401).json({ success: false, error: 'Account unavailable.' });
    }

    if (!user.isActive) return res.status(403).json({ success: false, error: 'This account is inactive.' });
    const accessToken = signAccessToken({
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    });

    return res.json({ success: true, accessToken, user: serializeUser(user) });
  } catch (err) {
    console.error('Refresh error:', err);
    return res.status(401).json({ success: false, error: 'Could not restore session.' });
  }
});

// POST /api/v1/auth/logout
router.post('/logout', async (req, res) => {
  try {
    const rawToken = parseCookie(req.headers.cookie, REFRESH_COOKIE_NAME);
    if (rawToken) {
      await db
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(eq(refreshTokens.tokenHash, hashToken(rawToken)));
    }
    clearRefreshCookie(res);
    return res.json({ success: true });
  } catch {
    clearRefreshCookie(res);
    return res.json({ success: true });
  }
});

// GET /api/v1/auth/admin-bootstrap-status
router.get('/admin-bootstrap-status', async (_req, res) => {
  try {
    const [{ value }] = await db
      .select({ value: count() })
      .from(users)
      .where(inArray(users.role, ['admin', 'super_admin', 'manager']));
    return res.json({
      success: true,
      hasAdmin: Number(value) > 0,
      requiresPasscode: Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE),
    });
  } catch (err) {
    console.error('Bootstrap status error:', err);
    return res.status(500).json({ success: false, error: 'Unable to check admin setup status.' });
  }
});

// POST /api/v1/auth/admin-bootstrap - First-run owner claim (locks once an admin exists)
router.post('/admin-bootstrap', async (req, res) => {
  try {
    const [{ value }] = await db
      .select({ value: count() })
      .from(users)
      .where(inArray(users.role, ['admin', 'super_admin', 'manager']));

    if (Number(value) > 0) {
      return res.status(403).json({
        success: false,
        error: 'An administrator account has already been claimed. Please sign in normally.',
      });
    }

    const expectedPasscode = process.env.ADMIN_BOOTSTRAP_PASSCODE;
    if (expectedPasscode && String(req.body?.passcode || '') !== expectedPasscode) {
      return res.status(403).json({ success: false, error: 'Invalid admin setup passcode.' });
    }

    const fullName = String(req.body?.fullName || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (fullName.length < 2 || !email.includes('@') || password.length < 8) {
      return res.status(400).json({
        success: false,
        error: 'Provide full name, valid email, and a password of at least 8 characters.',
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);

    let adminUser: typeof users.$inferSelect;
    if (existing.length > 0) {
      const [updated] = await db
        .update(users)
        .set({ fullName, passwordHash, role: 'super_admin', isActive: true, updatedAt: new Date() })
        .where(eq(users.id, existing[0].id))
        .returning();
      adminUser = updated;
    } else {
      const [created] = await db
        .insert(users)
        .values({
          email,
          fullName,
          passwordHash,
          role: 'super_admin',
          loyaltyTier: 'Gold',
          isEmailVerified: true,
        })
        .returning();
      adminUser = created;
    }

    await logAdminAudit(adminUser.email, 'ADMIN_BOOTSTRAP_CLAIM', 'user', adminUser.id);

    const accessToken = signAccessToken({
      id: adminUser.id,
      email: adminUser.email,
      fullName: adminUser.fullName,
      role: adminUser.role,
    });
    await issueRefreshSession(res, adminUser.id);

    return res.status(201).json({ success: true, accessToken, user: serializeUser(adminUser) });
  } catch (err) {
    console.error('Admin bootstrap error:', err);
    return res.status(500).json({ success: false, error: 'Unable to complete admin setup.' });
  }
});

// Authenticated Profile & Addresses
router.get('/me', requireAuth, async (req: AuthRequest, res) => {
  const [user] = await db.select().from(users).where(eq(users.id, req.authUser!.id)).limit(1);
  if (!user) return res.status(404).json({ success: false, error: 'User not found.' });
  const [prefs] = await db
    .select()
    .from(notificationPreferences)
    .where(eq(notificationPreferences.userId, user.id))
    .limit(1);
  return res.json({ success: true, user: serializeUser(user), preferences: prefs || null });
});

// Optional, user-initiated import of private Google profile fields.
router.post('/google-profile-sync', requireAuth, async (req: AuthRequest, res) => {
  const accessToken = String(req.body?.accessToken || '').trim();
  if (!accessToken || accessToken.length > 5000) {
    return res.status(400).json({ success: false, error: 'Google authorization is missing or invalid.' });
  }
  try {
    const googleHeaders = { Authorization: `Bearer ${accessToken}` };
    const identityResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: googleHeaders });
    if (!identityResponse.ok) {
      return res.status(401).json({ success: false, error: 'Google authorization expired. Please try the import again.' });
    }
    const identity = (await identityResponse.json()) as { email?: string; email_verified?: boolean };
    if (!identity.email_verified || String(identity.email || '').toLowerCase() !== req.authUser!.email.toLowerCase()) {
      return res.status(403).json({ success: false, error: 'Please choose the same verified Google account used for this profile.' });
    }

    const peopleUrl = new URL('https://people.googleapis.com/v1/people/me');
    peopleUrl.searchParams.set('personFields', 'names,emailAddresses,phoneNumbers,birthdays,genders,photos');
    peopleUrl.searchParams.set('sources', 'READ_SOURCE_TYPE_PROFILE');
    const peopleResponse = await fetch(peopleUrl, { headers: googleHeaders });
    if (!peopleResponse.ok) {
      return res.status(403).json({
        success: false,
        error: 'Google did not allow access to these profile fields. Confirm the People API is enabled and approve the requested fields in Google.',
      });
    }
    const person = (await peopleResponse.json()) as any;
    const primary = (items: any[] = []) => items.find((item) => item?.metadata?.primary) || items[0];
    const phone = String(primary(person.phoneNumbers)?.canonicalForm || primary(person.phoneNumbers)?.value || '').trim();
    const birthday = primary(person.birthdays)?.date;
    const dateOfBirth = birthday?.year && birthday?.month && birthday?.day
      ? `${String(birthday.year).padStart(4, '0')}-${String(birthday.month).padStart(2, '0')}-${String(birthday.day).padStart(2, '0')}`
      : '';
    const rawGender = String(primary(person.genders)?.value || '').toLowerCase();
    const gender = rawGender === 'male' ? 'Male' : rawGender === 'female' ? 'Female' : rawGender === 'other' ? 'Other' : '';
    const photo = (person.photos || []).find((item: any) => item?.metadata?.primary && !item?.metadata?.default)
      || (person.photos || []).find((item: any) => item?.url && !item?.metadata?.default);
    const googleName = String(primary(person.names)?.displayName || '').trim();
    const updates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
    if (phone) updates.phone = phone;
    if (dateOfBirth) updates.dateOfBirth = dateOfBirth;
    if (gender) updates.gender = gender;
    if (photo?.url) updates.avatarUrl = String(photo.url);
    if (googleName && (!req.authUser!.fullName || req.authUser!.fullName === req.authUser!.email.split('@')[0])) {
      updates.fullName = googleName;
    }
    const [updated] = await db.update(users).set(updates).where(eq(users.id, req.authUser!.id)).returning();
    return res.json({
      success: true,
      user: serializeUser(updated),
      imported: { phone: Boolean(phone), dateOfBirth: Boolean(dateOfBirth), gender: Boolean(gender), avatarUrl: Boolean(photo?.url), fullName: Boolean(googleName) },
    });
  } catch (err) {
    console.error('Google profile sync error:', err);
    return res.status(502).json({ success: false, error: 'Unable to read Google profile details right now.' });
  }
});

router.put('/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const fullName = String(req.body?.fullName || '').trim();
    const phone = String(req.body?.phone || '').trim() || null;
    const dateOfBirth = String(req.body?.dateOfBirth || '').trim() || null;
    const gender = String(req.body?.gender || '').trim() || null;

    const [updated] = await db
      .update(users)
      .set({
        fullName: fullName || undefined,
        phone,
        dateOfBirth,
        gender,
        updatedAt: new Date(),
      })
      .where(eq(users.id, req.authUser!.id))
      .returning();

    return res.json({ success: true, user: serializeUser(updated) });
  } catch {
    return res.status(500).json({ success: false, error: 'Failed to update profile.' });
  }
});

router.post('/avatar', requireAuth, (req: AuthRequest, res) => {
  mediaUpload.single('file')(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ success: false, error: 'Upload one image file (max 10 MB).' });
    }
    try {
      if (!req.file) {
        return res.status(400).json({ success: false, error: 'Please select an image file.' });
      }
      const saved = saveMedia(req.file);
      if (saved.mediaType !== 'image') {
        return res.status(400).json({ success: false, error: 'Profile avatar must be a JPG, PNG, or WebP image.' });
      }
      const [updated] = await db
        .update(users)
        .set({ avatarUrl: saved.imageUrl, updatedAt: new Date() })
        .where(eq(users.id, req.authUser!.id))
        .returning();
      return res.json({ success: true, avatarUrl: saved.imageUrl, user: serializeUser(updated) });
    } catch (error: any) {
      return res.status(400).json({ success: false, error: error?.message || 'Unable to upload profile photo.' });
    }
  });
});

router.put('/preferences', requireAuth, async (req: AuthRequest, res) => {
  try {
    const b = req.body || {};
    const values = {
      userId: req.authUser!.id,
      orderUpdates: Boolean(b.orderUpdates ?? true),
      newCollections: Boolean(b.newCollections ?? true),
      exclusiveOffers: Boolean(b.exclusiveOffers ?? true),
      wishlistAlerts: Boolean(b.wishlistAlerts ?? true),
      newsletters: Boolean(b.newsletters ?? false),
      announcementPopups: Boolean(b.announcementPopups ?? true),
      accountSecurityAlerts: Boolean(b.accountSecurityAlerts ?? true),
      preferredChannel: String(b.preferredChannel || 'Email & SMS'),
    };
    const [saved] = await db
      .insert(notificationPreferences)
      .values(values)
      .onConflictDoUpdate({
        target: notificationPreferences.userId,
        set: values,
      })
      .returning();
    return res.json({ success: true, preferences: saved });
  } catch {
    return res.status(500).json({ success: false, error: 'Failed to save preferences.' });
  }
});

router.get('/addresses', requireAuth, async (req: AuthRequest, res) => {
  const list = await db
    .select()
    .from(addresses)
    .where(eq(addresses.userId, req.authUser!.id))
    .orderBy(desc(addresses.isDefault), desc(addresses.createdAt));
  return res.json({ success: true, addresses: list });
});

router.post('/addresses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const b = req.body || {};
    if (!String(b.fullName || '').trim() || !String(b.phone || '').trim() || !String(b.addressLine1 || '').trim() || !String(b.city || '').trim() || !String(b.state || '').trim() || !/^\d{6}$/.test(String(b.pincode || ''))) {
      return res.status(400).json({ success: false, error: 'Complete the address and enter a valid 6-digit PIN code.' });
    }
    const created = await db.transaction(async (tx) => {
    await tx.select().from(users).where(eq(users.id, req.authUser!.id)).for('update');
    const existing = await tx.select().from(addresses).where(eq(addresses.userId, req.authUser!.id));
    const isDefault = b.isDefault === true || existing.length === 0;
    if (isDefault) await tx.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, req.authUser!.id));
    const [saved] = await tx
      .insert(addresses)
      .values({
        userId: req.authUser!.id,
        label: String(b.label || 'Home'),
        fullName: String(b.fullName || req.authUser!.fullName),
        phone: String(b.phone || ''),
        addressLine1: String(b.addressLine1 || ''),
        addressLine2: b.addressLine2 ? String(b.addressLine2) : null,
        landmark: b.landmark ? String(b.landmark) : null,
        city: String(b.city || '').trim(),
        state: normalizeIndianState(b.state, b.pincode),
        pincode: String(b.pincode || '').trim(),
        country: 'India',
        isDefault,
      })
      .returning();
    return saved;
    });
    return res.status(201).json({ success: true, address: created });
  } catch {
    return res.status(400).json({ success: false, error: 'Unable to save address.' });
  }
});

router.put('/addresses/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const addrId = Number(req.params.id);
    const b = req.body || {};
    if (
      !Number.isFinite(addrId) ||
      !String(b.fullName || '').trim() ||
      !String(b.phone || '').trim() ||
      !String(b.addressLine1 || '').trim() ||
      !String(b.city || '').trim() ||
      !String(b.state || '').trim() ||
      !/^\d{6}$/.test(String(b.pincode || '').trim())
    ) {
      return res
        .status(400)
        .json({ success: false, error: 'Complete the address and enter a valid 6-digit PIN code.' });
    }
    const updated = await db.transaction(async (tx) => {
      await tx.select().from(users).where(eq(users.id, req.authUser!.id)).for('update');
      const [existingTarget] = await tx
        .select()
        .from(addresses)
        .where(and(eq(addresses.id, addrId), eq(addresses.userId, req.authUser!.id)))
        .limit(1);
      if (!existingTarget) return null;

      let nextDefault = existingTarget.isDefault;
      if (b.isDefault === true) {
        await tx.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, req.authUser!.id));
        nextDefault = true;
      } else if (b.isDefault === false && existingTarget.isDefault) {
        const allUserAddresses = await tx
          .select()
          .from(addresses)
          .where(eq(addresses.userId, req.authUser!.id));
        const other = allUserAddresses.find((row) => row.id !== addrId);
        if (other) {
          await tx.update(addresses).set({ isDefault: true }).where(eq(addresses.id, other.id));
          nextDefault = false;
        }
      }

      const [saved] = await tx
        .update(addresses)
        .set({
          label: String(b.label || existingTarget.label || 'Home').trim(),
          fullName: String(b.fullName).trim(),
          phone: String(b.phone).trim(),
          addressLine1: String(b.addressLine1).trim(),
          addressLine2: b.addressLine2 ? String(b.addressLine2).trim() : null,
          landmark: b.landmark ? String(b.landmark).trim() : null,
          city: String(b.city).trim(),
          state: normalizeIndianState(b.state, b.pincode),
          pincode: String(b.pincode).trim(),
          country: 'India',
          isDefault: nextDefault,
        })
        .where(and(eq(addresses.id, addrId), eq(addresses.userId, req.authUser!.id)))
        .returning();
      return saved;
    });
    if (!updated) return res.status(404).json({ success: false, error: 'Address not found.' });
    return res.json({ success: true, address: updated });
  } catch {
    return res.status(400).json({ success: false, error: 'Unable to update address.' });
  }
});

router.delete('/addresses/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const removed = await db.transaction(async (tx) => {
      await tx.select().from(users).where(eq(users.id, req.authUser!.id)).for('update');
      const [deleted] = await tx.delete(addresses).where(and(eq(addresses.id, Number(req.params.id)), eq(addresses.userId, req.authUser!.id))).returning();
      if (deleted?.isDefault) {
        const [next] = await tx.select().from(addresses).where(eq(addresses.userId, req.authUser!.id)).orderBy(desc(addresses.createdAt)).limit(1);
        if (next) await tx.update(addresses).set({ isDefault: true }).where(eq(addresses.id, next.id));
      }
      return deleted;
    });
    if (!removed) return res.status(404).json({ success: false, error: 'Address not found.' });
    return res.json({ success: true });
  } catch { return res.status(500).json({ success: false, error: 'Unable to delete address.' }); }
});

router.patch('/addresses/:id/default', requireAuth, async (req: AuthRequest, res) => {
  try {
    const saved = await db.transaction(async (tx) => {
      await tx.select().from(users).where(eq(users.id, req.authUser!.id)).for('update');
      const [target] = await tx.select().from(addresses).where(and(eq(addresses.id, Number(req.params.id)), eq(addresses.userId, req.authUser!.id))).limit(1);
      if (!target) return null;
      await tx.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, req.authUser!.id));
      await tx.update(addresses).set({ isDefault: true }).where(eq(addresses.id, target.id));
      return target;
    });
    if (!saved) return res.status(404).json({ success: false, error: 'Address not found.' });
    res.json({ success: true });
  } catch { res.status(500).json({ success: false, error: 'Unable to update default address.' }); }
});

router.get('/reviews', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db.select({ review: reviews, productName: products.name, slug: products.slug }).from(reviews)
      .innerJoin(products, eq(reviews.productId, products.id)).where(eq(reviews.userId, req.authUser!.id)).orderBy(desc(reviews.createdAt));
    res.json({ success: true, reviews: rows.map(r => ({ ...r.review, productName: r.productName, slug: r.slug })) });
  } catch { res.status(500).json({ success: false, error: 'Unable to load reviews.' }); }
});

export default router;
