import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { StoreLayout } from '../../components/layout/StoreLayout';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { isFirebaseConfigured } from '../../lib/firebase';
import { LotusMark, SAREE_ASSETS } from '../../components/common/BrandElements';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: {
            client_id: string;
            callback: (res: { credential?: string }) => void;
            use_fedcm_for_prompt?: boolean;
            ux_mode?: 'popup' | 'redirect';
          }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
          prompt: () => void;
        };
      };
    };
  }
}

type Mode = 'login' | 'register' | 'otp' | 'forgot' | 'reset';

const titles: Record<Mode, string> = {
  login: 'Welcome Back',
  register: 'Create Your Account',
  otp: 'Mobile OTP Login',
  forgot: 'Forgot Password',
  reset: 'Reset Password',
};

const subtitles: Record<Mode, string> = {
  login: 'Sign in to manage your saree orders, saved addresses, and wishlist.',
  register: 'Join Keerthana Collections to unlock handloom exclusives and 100 welcome reward points.',
  otp: 'Sign in quickly using a one-time SMS verification code.',
  forgot: 'Enter your registered email to receive password reset instructions.',
  reset: 'Set a strong new password to protect your Keerthana Collections account.',
};

function getPasswordStrength(pwd: string): { score: number; label: string; color: string } {
  if (!pwd) return { score: 0, label: '', color: '#E5D1BA' };
  let score = 0;
  if (pwd.length >= 8) score += 1;
  if (/[A-Za-z]/.test(pwd) && /[0-9]/.test(pwd)) score += 1;
  if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score += 1;
  if (/[^A-Za-z0-9]/.test(pwd) || pwd.length >= 12) score += 1;
  if (score <= 1) return { score: 1, label: 'Weak', color: '#B3263A' };
  if (score === 2) return { score: 2, label: 'Fair', color: '#C68B2C' };
  if (score === 3) return { score: 3, label: 'Good', color: '#800E30' };
  return { score: 4, label: 'Strong', color: '#1F6E3D' };
}

function formatTimer(totalSec: number): string {
  const m = Math.floor(Math.max(0, totalSec) / 60);
  const s = Math.max(0, totalSec) % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function AuthPage({ initialMode = 'login' }: { initialMode?: Mode }) {
  const [params] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [messageKind, setMessageKind] = useState<'error' | 'info' | 'success'>('info');
  const [otpSent, setOtpSent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordDraft, setPasswordDraft] = useState('');
  const [confirmPasswordDraft, setConfirmPasswordDraft] = useState('');
  const [rememberMe, setRememberMe] = useState(true);

  // Email OTP Registration state
  const [verifyPending, setVerifyPending] = useState<{
    email: string;
    maskedEmail: string;
  } | null>(null);
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const [expiryTimer, setExpiryTimer] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Forgot -> Reset handoff state
  const [resetEmailPrefill, setResetEmailPrefill] = useState<string>(params.get('email') || '');
  const [resetOtpMode, setResetOtpMode] = useState<boolean>(!params.get('token'));

  // Google Auth Config (honors Admin enable/disable toggle; hidden when unconfigured)
  const [googleConfig, setGoogleConfig] = useState<{
    enabled: boolean;
    clientId: string;
    oauthCodeFlowReady: boolean;
    redirectUri: string | null;
  }>({
    enabled: Boolean(isFirebaseConfigured),
    clientId: '',
    oauthCodeFlowReady: false,
    redirectUri: null,
  });
  const [gisReady, setGisReady] = useState(false);
  const [gisFailed, setGisFailed] = useState(false);
  const [googleCallbackBusy, setGoogleCallbackBusy] = useState(false);
  const gisContainerRef = useRef<HTMLDivElement | null>(null);
  const handledOAuthCodeRef = useRef<string | null>(null);

  const { setSession, loginWithGoogle, loginWithGoogleCredential, loginWithGoogleCode, showToast } = useApp();
  const navigate = useNavigate();

  const rawRedirect = params.get('redirect') || '';
  const safeRedirect = rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : '/account';
  const redirectQuery = rawRedirect.startsWith('/') && !rawRedirect.startsWith('//')
    ? `?redirect=${encodeURIComponent(safeRedirect)}`
    : '';
  const isCheckoutRedirect = safeRedirect.startsWith('/checkout');
  const urlToken = params.get('token') || '';

  useEffect(() => {
    setMessage('');
    setOtpSent(false);
    setVerifyPending(null);
    setOtpDigits(['', '', '', '', '', '']);
    setPasswordDraft('');
    setConfirmPasswordDraft('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    if (params.get('token')) {
      setResetOtpMode(false);
    } else {
      setResetOtpMode(true);
    }
    if (params.get('email')) {
      setResetEmailPrefill(params.get('email') || '');
    }
  }, [initialMode, params]);

  useEffect(() => {
    if (expiryTimer <= 0 && resendCooldown <= 0) return;
    const t = window.setInterval(() => {
      setExpiryTimer((s) => (s > 0 ? s - 1 : 0));
      setResendCooldown((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [expiryTimer, resendCooldown]);

  useEffect(() => {
    let active = true;
    api
      .get('/auth/google-config')
      .then(({ data }) => {
        if (!active) return;
        const enabled = Boolean(data?.enabled && (data?.googleClientId || isFirebaseConfigured));
        const clientId = String(data?.googleClientId || '').trim();
        setGoogleConfig({
          enabled,
          clientId,
          oauthCodeFlowReady: Boolean(data?.oauthCodeFlowReady),
          redirectUri: data?.redirectUri ? String(data.redirectUri) : null,
        });
      })
      .catch(() => {
        if (!active) return;
        setGoogleConfig({
          enabled: Boolean(isFirebaseConfigured),
          clientId: '',
          oauthCodeFlowReady: false,
          redirectUri: null,
        });
      });
    return () => {
      active = false;
    };
  }, []);

  // Handle OAuth 2.0 ?code=... callback cleanly without hanging on FedCM gsi/transform
  useEffect(() => {
    const code = params.get('code');
    const oauthErr = params.get('error');
    if (oauthErr) {
      setMessageKind('error');
      setMessage('Google Sign-In was cancelled or denied.');
      window.history.replaceState({}, document.title, window.location.pathname);
      return;
    }
    if (!code || handledOAuthCodeRef.current === code) return;
    handledOAuthCodeRef.current = code;

    const returnedState = params.get('state') || '';
    const savedState = window.sessionStorage.getItem('aarini_google_oauth_state') || '';
    const savedRedirectUri =
      window.sessionStorage.getItem('aarini_google_oauth_redirect') ||
      `${window.location.origin}/login`;
    const postAuthTarget =
      window.sessionStorage.getItem('aarini_google_oauth_next') || safeRedirect;

    window.sessionStorage.removeItem('aarini_google_oauth_state');
    window.sessionStorage.removeItem('aarini_google_oauth_redirect');
    window.sessionStorage.removeItem('aarini_google_oauth_next');
    window.history.replaceState({}, document.title, window.location.pathname);

    if (savedState && returnedState && savedState !== returnedState) {
      setMessageKind('error');
      setMessage('Security state check failed for Google Sign-In. Please try again.');
      return;
    }

    setGoogleCallbackBusy(true);
    setBusy(true);
    setMessage('');
    loginWithGoogleCode(code, savedRedirectUri)
      .then(() => navigate(postAuthTarget))
      .catch((err: any) => {
        setMessageKind('error');
        setMessage(err?.response?.data?.error || err?.message || 'Google sign-in failed.');
      })
      .finally(() => {
        setGoogleCallbackBusy(false);
        setBusy(false);
      });
  }, [params, loginWithGoogleCode, navigate, safeRedirect]);

  const startGoogleOAuthRedirect = () => {
    if (!googleConfig.clientId) return;
    const redirectUri = `${window.location.origin}/login`;
    const state =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}_${Math.random().toString(36).slice(2)}`;
    window.sessionStorage.setItem('aarini_google_oauth_state', state);
    window.sessionStorage.setItem('aarini_google_oauth_redirect', redirectUri);
    window.sessionStorage.setItem('aarini_google_oauth_next', safeRedirect);

    const authParams = new URLSearchParams({
      client_id: googleConfig.clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
      access_type: 'online',
    });
    setGoogleCallbackBusy(true);
    window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${authParams.toString()}`);
  };

  useEffect(() => {
    if (
      isFirebaseConfigured ||
      !googleConfig.enabled ||
      !googleConfig.clientId ||
      googleConfig.oauthCodeFlowReady ||
      verifyPending ||
      !['login', 'register'].includes(initialMode)
    ) {
      return;
    }

    const initGis = () => {
      if (!window.google?.accounts?.id || !gisContainerRef.current) return;
      window.google.accounts.id.initialize({
        client_id: googleConfig.clientId,
        use_fedcm_for_prompt: false,
        ux_mode: 'popup',
        callback: async (response) => {
          if (!response?.credential) return;
          setBusy(true);
          setMessage('');
          try {
            await loginWithGoogleCredential(response.credential);
            navigate(safeRedirect);
          } catch (err: any) {
            setMessageKind('error');
            setMessage(err?.response?.data?.error || err?.message || 'Google sign-in failed.');
          } finally {
            setBusy(false);
          }
        },
      });
      gisContainerRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(gisContainerRef.current, {
        theme: 'outline',
        size: 'large',
        width: Math.min(360, gisContainerRef.current.offsetWidth || 340),
        text: 'continue_with',
        shape: 'rectangular',
      });
      setGisReady(true);
    };

    if (window.google?.accounts?.id) {
      initGis();
      return;
    }

    const existing = document.getElementById('google-gsi-client');
    if (existing) {
      existing.addEventListener('load', initGis);
      return () => existing.removeEventListener('load', initGis);
    }

    const script = document.createElement('script');
    script.id = 'google-gsi-client';
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => {
      setGisFailed(false);
      initGis();
    };
    script.onerror = () => {
      setGisFailed(true);
    };
    document.head.appendChild(script);
    return () => {
      script.onload = null;
      script.onerror = null;
    };
  }, [googleConfig, initialMode, verifyPending, loginWithGoogleCredential, navigate, safeRedirect]);

  const strength = useMemo(() => getPasswordStrength(passwordDraft), [passwordDraft]);
  const googleVisible = googleConfig.enabled && (Boolean(googleConfig.clientId) || isFirebaseConfigured);

  const handleOtpDigitChange = (index: number, raw: string) => {
    const clean = raw.replace(/\D/g, '');
    if (!clean) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }
    if (clean.length > 1) {
      const sliced = clean.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      sliced.forEach((ch, idx) => {
        next[idx] = ch;
      });
      setOtpDigits(next);
      const focusIdx = Math.min(5, sliced.length);
      otpInputRefs.current[focusIdx]?.focus();
      return;
    }
    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    if (index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const verifyRegistrationOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyPending || busy) return;
    const code = otpDigits.join('');
    if (!/^\d{6}$/.test(code)) {
      setMessageKind('error');
      setMessage('Enter all 6 digits of your verification code.');
      return;
    }

    setBusy(true);
    setMessage('');
    try {
      const { data } = await api.post('/auth/verify-email-otp', {
        email: verifyPending.email,
        otp: code,
      });
      if (data?.success && data.accessToken) {
        setSession(data.accessToken, data.user);
        showToast(`Welcome to Keerthana Collections, ${data.user.fullName}!`, 'success');
        navigate(safeRedirect);
      }
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'Invalid verification code.';
      setMessageKind('error');
      setMessage(msg);
      showToast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleResendRegistrationOtp = async () => {
    if (!verifyPending || busy || resendCooldown > 0) return;
    setBusy(true);
    setMessage('');
    try {
      const { data } = await api.post('/auth/resend-email-otp', {
        email: verifyPending.email,
        purpose: 'registration',
      });
      setOtpDigits(['', '', '', '', '', '']);
      setExpiryTimer(Number(data?.expiresInSeconds || 600));
      setResendCooldown(Number(data?.cooldownSeconds || 60));
      setMessageKind('success');
      setMessage(data?.message || 'A new verification code was sent to your email.');
      otpInputRefs.current[0]?.focus();
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'Could not resend verification code.';
      if (err?.response?.data?.cooldownSeconds) {
        setResendCooldown(Number(err.response.data.cooldownSeconds));
      }
      setMessageKind('error');
      setMessage(msg);
    } finally {
      setBusy(false);
    }
  };

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;

    if (initialMode === 'register' || initialMode === 'reset') {
      if (confirmPasswordDraft !== passwordDraft) {
        setMessageKind('error');
        setMessage('Passwords do not match. Please re-enter cleanly.');
        return;
      }
    }

    setBusy(true);
    setMessage('');
    try {
      const endpoint =
        initialMode === 'otp'
          ? otpSent
            ? 'otp/verify'
            : 'otp/request'
          : initialMode === 'forgot'
          ? 'forgot-password'
          : initialMode === 'reset'
          ? 'reset-password'
          : initialMode;

      const payload =
        initialMode === 'reset'
          ? {
              token: !resetOtpMode ? fields.token || urlToken : '',
              email: resetOtpMode ? fields.email : '',
              otp: resetOtpMode ? fields.otp : '',
              newPassword: fields.password,
            }
          : { ...fields, rememberMe };

      const { data } = await api.post(`/auth/${endpoint}`, payload);

      if (data?.requiresVerification && data?.email) {
        setVerifyPending({
          email: data.email,
          maskedEmail: data.maskedEmail || data.email,
        });
        setExpiryTimer(Number(data.expiresInSeconds || 600));
        setResendCooldown(Number(data.cooldownSeconds || 60));
        setOtpDigits(['', '', '', '', '', '']);
        setMessageKind('info');
        setMessage(data.message || `Enter the 6-digit OTP sent to ${data.maskedEmail}.`);
        showToast('Verification OTP sent to your email.', 'info');
        window.setTimeout(() => otpInputRefs.current[0]?.focus(), 100);
        return;
      }

      if (data.accessToken) {
        setSession(data.accessToken, data.user);
        showToast(`Signed in as ${data.user.fullName}`, 'success');
        navigate(safeRedirect);
        return;
      }

      if (initialMode === 'otp') {
        setOtpSent(true);
      }
      if (initialMode === 'forgot') {
        setResetEmailPrefill(String(fields.email || '').trim());
      }
      if (initialMode === 'reset') {
        showToast('Password updated! Please sign in with your new password.', 'success');
        navigate('/login');
        return;
      }

      const infoMsg = [
        data.message || 'Request completed.',
        data.devOtpPreview && `Test OTP: ${data.devOtpPreview}`,
      ]
        .filter(Boolean)
        .join(' ');
      setMessageKind('success');
      setMessage(infoMsg);
      showToast(data.message || 'Request updated.', 'success');
    } catch (error: any) {
      const errMsg = error?.response?.data?.error || 'Unable to complete request. Please try again.';
      setMessageKind('error');
      setMessage(errMsg);
      showToast(errMsg, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <StoreLayout>
      <main className="max-w-[1060px] mx-auto px-4 sm:px-6 py-8 sm:py-12 pb-28 lg:pb-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 rounded-[24px] overflow-hidden border border-[#E5D1BA] bg-[#FFFDFB] shadow-[0_18px_50px_rgba(90,45,25,0.09)]">
          {/* Desktop Brand Showcase Column */}
          <div className="hidden lg:flex lg:col-span-5 relative flex-col justify-between p-8 text-white bg-[#5D0922] overflow-hidden">
            <img
              src={SAREE_ASSETS.heroBridal}
              alt="Keerthana Collections Heritage Drape"
              className="absolute inset-0 w-full h-full object-cover object-center opacity-45"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(165deg, rgba(128,14,48,0.88) 0%, rgba(74,6,25,0.92) 60%, rgba(52,5,18,0.96) 100%)',
              }}
            />

            <div className="relative z-10 space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/12 border border-[#F6E1B7]/30 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#F6E1B7]">
                <img src="/assets/brand/keerthana-logo.png" alt="Keerthana Collections" className="w-5 h-4 object-contain" />
                <span>Keerthana Collections</span>
              </div>
              <h2 className="font-serif text-3xl font-bold leading-snug text-[#FFFDFB]">
                Handpicked Heritage Sarees Crafted for Every Celebration
              </h2>
              <p className="text-xs text-[#F6E1B7]/85 leading-relaxed">
                Curated Banarasi katan brocades, luminous Kanchipuram temple borders, and effortless festive weaves.
              </p>
            </div>

            <div className="relative z-10 space-y-3 pt-8 border-t border-white/15 text-xs">
              <div className="flex items-center gap-2.5 text-[#FAF3EB]">
                <ShieldCheck className="w-4 h-4 text-[#F6E1B7] shrink-0" />
                <span>100% Authentic & Silk-Mark Inspired Quality</span>
              </div>
              <div className="flex items-center gap-2.5 text-[#FAF3EB]">
                <Truck className="w-4 h-4 text-[#F6E1B7] shrink-0" />
                <span>Real-time Dispatch & Express Delivery Updates</span>
              </div>
              <div className="flex items-center gap-2.5 text-[#FAF3EB]">
                <Sparkles className="w-4 h-4 text-[#F6E1B7] shrink-0" />
                <span>Earn Loyalty Rewards on Every Handwoven Order</span>
              </div>
            </div>
          </div>

          {/* Interactive Authentication Form Column */}
          <div className="lg:col-span-7 p-6 sm:p-9 lg:p-10 space-y-6 bg-[#FFFDFB]">
            {verifyPending ? (
              /* Dedicated 6-Digit Email OTP Verification Screen */
              <div className="space-y-6">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setVerifyPending(null);
                      setMessage('');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#800E30] hover:underline"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Change Email
                  </button>
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#FAEEE7] text-[#800E30] tabular-nums">
                    Expires in {formatTimer(expiryTimer)}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <div className="w-11 h-11 rounded-2xl bg-[#FAEEE7] border border-[#E5C9BE] text-[#800E30] flex items-center justify-center mb-2">
                    <MailCheck className="w-5 h-5" />
                  </div>
                  <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#800E30]">Verify Your Email</h1>
                  <p className="text-xs sm:text-sm text-[#5B4048] leading-relaxed">
                    Enter the 6-digit verification code sent to{' '}
                    <strong className="text-[#800E30]">{verifyPending.maskedEmail}</strong>.
                  </p>
                </div>

                <form onSubmit={verifyRegistrationOtp} className="space-y-5">
                  <div className="grid grid-cols-6 gap-2 sm:gap-2.5 max-w-sm">
                    {otpDigits.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={(el) => {
                          otpInputRefs.current[idx] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        aria-label={`OTP digit ${idx + 1}`}
                        value={digit}
                        onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                        className="h-12 sm:h-13 text-center font-mono text-lg sm:text-xl font-bold text-[#800E30] bg-[#FCF7F2] border border-[#DEC7B8] rounded-xl focus:outline-none focus:border-[#800E30] focus:ring-2 focus:ring-[#800E30]/15"
                      />
                    ))}
                  </div>

                  {message && (
                    <div
                      role={messageKind === 'error' ? 'alert' : 'status'}
                      className={`text-xs rounded-xl px-3.5 py-2.5 border ${
                        messageKind === 'error'
                          ? 'bg-[#FCE7EA] border-[#E6AEB6] text-[#800E30]'
                          : messageKind === 'success'
                          ? 'bg-[#EEF9F1] border-[#B6DFC2] text-[#1F6E3D]'
                          : 'bg-[#FAF3EB] border-[#E5D1BA] text-[#5B4048]'
                      }`}
                    >
                      {message}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy || otpDigits.join('').length !== 6}
                    className="aarini-btn-primary w-full py-3 text-sm font-semibold disabled:opacity-50"
                  >
                    {busy ? 'Verifying…' : 'Verify & Activate Account'}
                  </button>
                </form>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#EFE6DF] text-xs">
                  <span className="text-[#75645E]">Didn&apos;t receive the code? Check your spam folder.</span>
                  <button
                    type="button"
                    disabled={busy || resendCooldown > 0}
                    onClick={() => void handleResendRegistrationOtp()}
                    className="font-semibold text-[#800E30] hover:underline inline-flex items-center gap-1 disabled:opacity-50 disabled:no-underline tabular-nums"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {resendCooldown > 0 ? `Resend OTP (${resendCooldown}s)` : 'Resend OTP'}
                  </button>
                </div>
              </div>
            ) : (
              /* Login / Register / OTP / Forgot / Reset Screen */
              <>
                <div className="space-y-1.5">
                  <LotusMark className="w-8 h-5 mb-1.5" />
                  <h1 className="font-serif text-2xl sm:text-3xl text-[#800E30] font-bold">
                    {titles[initialMode]}
                  </h1>
                  <p className="text-xs sm:text-[13px] text-[#6B535A] leading-relaxed">
                    {subtitles[initialMode]}
                  </p>
                  {isCheckoutRedirect && ['login', 'register', 'otp'].includes(initialMode) && (
                    <div className="mt-2 rounded-lg bg-[#FAF3EB] border border-[#E5D1BA] px-3 py-2 text-xs text-[#5B4048]">
                      Sign in or create an account to continue to checkout. Your cart items are safely preserved.
                    </div>
                  )}
                </div>

                {/* Google Sign-In Section — strictly hidden when not configured/enabled */}
                {['login', 'register'].includes(initialMode) && googleVisible && (
                  <div className="space-y-3">
                    {!isFirebaseConfigured && googleConfig.clientId && googleConfig.oauthCodeFlowReady ? (
                      <button
                        type="button"
                        disabled={busy || googleCallbackBusy}
                        onClick={startGoogleOAuthRedirect}
                        className="group w-full py-3 px-4 rounded-xl border border-[#DFC9BA] bg-gradient-to-r from-[#FFFDFB] via-[#FDF6EE] to-[#FFFDFB] hover:border-[#800E30] hover:shadow-[0_6px_18px_rgba(128,14,48,0.12)] flex items-center justify-between gap-3 transition-all duration-200 disabled:opacity-60"
                      >
                        <span className="flex items-center gap-3">
                          <span className="w-8 h-8 rounded-lg bg-white border border-[#EFE3DC] shadow-2xs flex items-center justify-center shrink-0">
                            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                              <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                              <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                              <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                            </svg>
                          </span>
                          <span className="text-left">
                            <span className="block text-sm font-semibold text-[#2D181E] group-hover:text-[#800E30]">
                              {googleCallbackBusy ? 'Signing in with Google…' : 'Continue with Google'}
                            </span>
                            <span className="block text-[10.5px] text-[#75645E]">
                              Instant sign-in with your Google name &amp; email
                            </span>
                          </span>
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-[#FAEEE7] text-[#800E30] text-[10px] font-bold">
                          {googleCallbackBusy ? 'Please wait' : 'One-Click'}
                        </span>
                      </button>
                    ) : !isFirebaseConfigured && googleConfig.clientId ? (
                      <div className="space-y-2">
                        <div ref={gisContainerRef} className="min-h-[42px] flex justify-center sm:justify-start" />
                        {!gisReady && !gisFailed && (
                          <div className="text-xs text-[#6B535A]">Loading Google Sign-In…</div>
                        )}
                        {gisFailed && (
                          <div className="text-xs text-[#9E1C28]">
                            Unable to load Google Sign-In script. Check internet connection or browser ad-blocker.
                          </div>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          setMessage('');
                          try {
                            await loginWithGoogle();
                            navigate(safeRedirect);
                          } catch (err: any) {
                            setMessageKind('error');
                            setMessage(err?.response?.data?.error || err?.message || 'Google sign-in failed.');
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="w-full py-2.5 px-4 rounded-xl border border-[#DFC9BA] bg-[#FCF7F2] hover:bg-[#FAEEE7] flex items-center justify-center gap-3 text-sm font-semibold text-[#3B232A] transition-colors disabled:opacity-50"
                      >
                        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                          <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                          <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                          <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                        </svg>
                        <span>Continue with Google</span>
                      </button>
                    )}

                    <div className="relative flex items-center py-0.5">
                      <div className="flex-grow border-t border-[#EFE6DF]" />
                      <span className="mx-3 text-[11px] font-medium uppercase tracking-wider text-[#8C6D75]">
                        Or continue with email
                      </span>
                      <div className="flex-grow border-t border-[#EFE6DF]" />
                    </div>
                  </div>
                )}

                <form onSubmit={submit} className="space-y-4" key={`${initialMode}-${resetOtpMode}`}>
                  {(initialMode === 'register' || initialMode === 'otp') && (
                    <label className="block text-xs font-semibold text-[#5B4048]">
                      Full name
                      <input
                        name="fullName"
                        required={initialMode === 'register'}
                        autoComplete="name"
                        placeholder="e.g. Ananya Deshmukh"
                        className="aarini-input w-full mt-1"
                      />
                    </label>
                  )}

                  {initialMode !== 'otp' && (initialMode !== 'reset' || resetOtpMode) && (
                    <label className="block text-xs font-semibold text-[#5B4048]">
                      Email address
                      <input
                        name="email"
                        type="email"
                        required
                        defaultValue={initialMode === 'reset' ? resetEmailPrefill : undefined}
                        autoComplete="email"
                        placeholder="you@example.com"
                        className="aarini-input w-full mt-1"
                      />
                    </label>
                  )}

                  {initialMode === 'register' && (
                    <label className="block text-xs font-semibold text-[#5B4048]">
                      Mobile number <span className="font-normal text-[#8C6D75]">(Optional)</span>
                      <input
                        name="phone"
                        type="tel"
                        autoComplete="tel"
                        placeholder="+91 98765 43210"
                        className="aarini-input w-full mt-1"
                      />
                    </label>
                  )}

                  {initialMode === 'otp' && (
                    <label className="block text-xs font-semibold text-[#5B4048]">
                      Mobile number
                      <input
                        name="phone"
                        type="tel"
                        required
                        minLength={10}
                        placeholder="10-digit mobile number"
                        className="aarini-input w-full mt-1"
                      />
                    </label>
                  )}

                  {initialMode === 'otp' && otpSent && (
                    <label className="block text-xs font-semibold text-[#5B4048]">
                      6-Digit SMS OTP
                      <input
                        name="otp"
                        inputMode="numeric"
                        required
                        pattern="[0-9]{6}"
                        placeholder="Enter 6-digit code"
                        className="aarini-input w-full mt-1 font-mono tracking-widest"
                      />
                    </label>
                  )}

                  {initialMode === 'reset' && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-[#5B4048]">
                          {resetOtpMode ? 'Verify via 6-digit email OTP' : 'Verify via reset token from email link'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setResetOtpMode((v) => !v)}
                          className="text-[#800E30] font-semibold hover:underline"
                        >
                          {resetOtpMode ? 'Use link token instead' : 'Use 6-digit email code'}
                        </button>
                      </div>
                      {resetOtpMode ? (
                        <label className="block text-xs font-semibold text-[#5B4048]">
                          6-Digit Reset Code
                          <input
                            name="otp"
                            inputMode="numeric"
                            required
                            pattern="[0-9]{6}"
                            placeholder="Enter 6-digit code from email"
                            className="aarini-input w-full mt-1 font-mono tracking-widest"
                          />
                        </label>
                      ) : (
                        <label className="block text-xs font-semibold text-[#5B4048]">
                          Reset Token
                          <input
                            name="token"
                            required
                            defaultValue={urlToken}
                            className="aarini-input w-full mt-1 font-mono text-xs"
                          />
                        </label>
                      )}
                    </div>
                  )}

                  {['login', 'register', 'reset'].includes(initialMode) && (
                    <div className="space-y-2">
                      <label className="block text-xs font-semibold text-[#5B4048]">
                        {initialMode === 'reset' ? 'New password' : 'Password'}
                        <div className="relative mt-1">
                          <input
                            name="password"
                            type={showPassword ? 'text' : 'password'}
                            required
                            minLength={8}
                            value={passwordDraft}
                            onChange={(e) => setPasswordDraft(e.target.value)}
                            autoComplete={initialMode === 'login' ? 'current-password' : 'new-password'}
                            placeholder="Minimum 8 characters (letters + numbers)"
                            className="aarini-input w-full pr-10"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((s) => !s)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#75645E] hover:text-[#800E30]"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </label>

                      {(initialMode === 'register' || initialMode === 'reset') && passwordDraft.length > 0 && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-[#75645E]">Password strength</span>
                            <span className="font-semibold" style={{ color: strength.color }}>
                              {strength.label}
                            </span>
                          </div>
                          <div className="grid grid-cols-4 gap-1 h-1.5">
                            {[1, 2, 3, 4].map((lvl) => (
                              <span
                                key={lvl}
                                className="rounded-full transition-colors"
                                style={{
                                  backgroundColor: strength.score >= lvl ? strength.color : '#EDE3DA',
                                }}
                              />
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {(initialMode === 'register' || initialMode === 'reset') && (
                    <label className="block text-xs font-semibold text-[#5B4048]">
                      Confirm password
                      <div className="relative mt-1">
                        <input
                          name="confirmPassword"
                          type={showConfirmPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          value={confirmPasswordDraft}
                          onChange={(e) => setConfirmPasswordDraft(e.target.value)}
                          autoComplete="new-password"
                          placeholder="Re-enter password"
                          className="aarini-input w-full pr-10"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((s) => !s)}
                          aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#75645E] hover:text-[#800E30]"
                        >
                          {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </label>
                  )}

                  {initialMode === 'login' && (
                    <div className="flex items-center justify-between text-xs pt-0.5">
                      <label className="inline-flex items-center gap-2 text-[#5B4048] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          className="accent-[#800E30] rounded"
                        />
                        <span>Keep me signed in</span>
                      </label>
                      <Link to="/forgot-password" className="font-semibold text-[#800E30] hover:underline">
                        Forgot password?
                      </Link>
                    </div>
                  )}

                  {message && (
                    <div
                      role={messageKind === 'error' ? 'alert' : 'status'}
                      className={`text-xs rounded-xl px-3.5 py-2.5 border break-words ${
                        messageKind === 'error'
                          ? 'bg-[#FCE7EA] border-[#E6AEB6] text-[#800E30]'
                          : messageKind === 'success'
                          ? 'bg-[#EEF9F1] border-[#B6DFC2] text-[#1F6E3D]'
                          : 'bg-[#FAF3EB] border-[#E5D1BA] text-[#5B4048]'
                      }`}
                    >
                      {message}
                      {initialMode === 'forgot' && messageKind === 'success' && (
                        <div className="mt-2">
                          <Link
                            to={`/reset-password${resetEmailPrefill ? `?email=${encodeURIComponent(resetEmailPrefill)}` : ''}`}
                            className="inline-flex items-center gap-1 font-semibold text-[#800E30] underline"
                          >
                            <KeyRound className="w-3.5 h-3.5" /> Enter 6-digit reset code →
                          </Link>
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="aarini-btn-primary w-full py-3 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {initialMode === 'login' && <Lock className="w-4 h-4" />}
                    {initialMode === 'register' && <CheckCircle2 className="w-4 h-4" />}
                    <span>
                      {busy
                        ? 'Please wait…'
                        : initialMode === 'otp'
                        ? otpSent
                          ? 'Verify SMS OTP'
                          : 'Send SMS OTP'
                        : initialMode === 'register'
                        ? 'Create Account & Send OTP'
                        : titles[initialMode]}
                    </span>
                  </button>
                </form>

                {/* Primary Mode Switchers */}
                <div className="pt-4 border-t border-[#EFE6DF] flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B535A]">
                  {initialMode === 'login' ? (
                    <span>
                      New to Keerthana Collections?{' '}
                      <Link to={`/register${redirectQuery}`} className="font-semibold text-[#800E30] hover:underline">
                        Create an account
                      </Link>
                    </span>
                  ) : (
                    <span>
                      Already have an account?{' '}
                      <Link to={`/login${redirectQuery}`} className="font-semibold text-[#800E30] hover:underline">
                        Sign in
                      </Link>
                    </span>
                  )}

                  <div className="flex flex-wrap gap-3 text-[#800E30] font-medium">
                    {initialMode !== 'otp' && (
                      <Link to={`/otp-login${redirectQuery}`} className="hover:underline">
                        Mobile OTP
                      </Link>
                    )}
                    {initialMode !== 'forgot' && initialMode !== 'login' && (
                      <Link to="/forgot-password" className="hover:underline">
                        Forgot Password
                      </Link>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    </StoreLayout>
  );
}
