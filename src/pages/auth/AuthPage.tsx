import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  MailCheck,
  RefreshCw,
  Smartphone,
} from 'lucide-react';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { isFirebaseConfigured } from '../../lib/firebase';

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
  login: 'Sign in to your account',
  register: 'Create an account',
  otp: 'Sign in with mobile OTP',
  forgot: 'Reset your password',
  reset: 'Set a new password',
};

const subtitles: Record<Mode, string> = {
  login: 'Access your orders, wishlist and saved addresses.',
  register: 'Track orders, save addresses and check out faster.',
  otp: 'Enter your mobile number to receive a one-time code.',
  forgot: 'Enter your email address to receive password reset instructions.',
  reset: 'Choose a strong password for your Keerthana Collections account.',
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

const GoogleLogoSvg: React.FC = () => (
  <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </svg>
);

export function AuthPage({ initialMode = 'login' }: { initialMode?: Mode }) {
  const [params] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [messageKind, setMessageKind] = useState<'error' | 'info' | 'success'>('info');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordDraft, setPasswordDraft] = useState('');
  const [confirmPasswordDraft, setConfirmPasswordDraft] = useState('');
  const [rememberMe, setRememberMe] = useState(false);

  // Mobile OTP state
  const [otpConfigLoaded, setOtpConfigLoaded] = useState(false);
  const [mobileOtpEnabled, setMobileOtpEnabled] = useState(false);
  const [countryCode, setCountryCode] = useState('+91');
  const [mobileNumber, setMobileNumber] = useState('');
  const [smsOtpValue, setSmsOtpValue] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [maskedPhone, setMaskedPhone] = useState('');
  const [mobileCooldown, setMobileCooldown] = useState(0);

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

  // Google Auth Config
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

  const { cart, setSession, loginWithGoogle, loginWithGoogleCredential, loginWithGoogleCode, showToast } = useApp();
  const navigate = useNavigate();

  const rawRedirect = params.get('redirect') || '';
  const safeRedirect = rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : '/account';
  const redirectQuery =
    rawRedirect.startsWith('/') && !rawRedirect.startsWith('//')
      ? `?redirect=${encodeURIComponent(safeRedirect)}`
      : '';
  const isCheckoutRedirect = safeRedirect.startsWith('/checkout');
  const hasSavedItems = Boolean((cart && cart.itemCount > 0) || safeRedirect.includes('buyNow=1'));
  const urlToken = params.get('token') || '';

  useEffect(() => {
    setMessage('');
    setOtpSent(false);
    setSmsOtpValue('');
    setVerifyPending(null);
    setOtpDigits(['', '', '', '', '', '']);
    setPasswordDraft('');
    setConfirmPasswordDraft('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setResetOtpMode(!params.get('token'));
    if (params.get('email')) {
      setResetEmailPrefill(params.get('email') || '');
    }
  }, [initialMode, params]);

  useEffect(() => {
    if (expiryTimer <= 0 && resendCooldown <= 0 && mobileCooldown <= 0) return;
    const t = window.setInterval(() => {
      setExpiryTimer((s) => (s > 0 ? s - 1 : 0));
      setResendCooldown((s) => (s > 0 ? s - 1 : 0));
      setMobileCooldown((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [expiryTimer, resendCooldown, mobileCooldown]);

  useEffect(() => {
    let active = true;
    Promise.allSettled([api.get('/auth/google-config'), api.get('/auth/otp-config')]).then(([gRes, otpRes]) => {
      if (!active) return;
      if (gRes.status === 'fulfilled') {
        const data = gRes.value.data;
        const enabled = Boolean(data?.enabled && (data?.googleClientId || isFirebaseConfigured));
        const clientId = String(data?.googleClientId || '').trim();
        setGoogleConfig({
          enabled,
          clientId,
          oauthCodeFlowReady: Boolean(data?.oauthCodeFlowReady),
          redirectUri: data?.redirectUri ? String(data.redirectUri) : null,
        });
      }
      if (otpRes.status === 'fulfilled') {
        setMobileOtpEnabled(Boolean(otpRes.value.data?.enabled));
        if (otpRes.value.data?.defaultCountryCode) {
          setCountryCode(String(otpRes.value.data.defaultCountryCode));
        }
      } else {
        setMobileOtpEnabled(false);
      }
      setOtpConfigLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Handle OAuth 2.0 ?code=... callback
  useEffect(() => {
    const code = params.get('code');
    const oauthErr = params.get('error');
    if (oauthErr) {
      setMessageKind('error');
      setMessage('Google sign-in was cancelled. Please try again.');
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
    const postAuthTarget = window.sessionStorage.getItem('aarini_google_oauth_next') || safeRedirect;

    window.sessionStorage.removeItem('aarini_google_oauth_state');
    window.sessionStorage.removeItem('aarini_google_oauth_redirect');
    window.sessionStorage.removeItem('aarini_google_oauth_next');
    window.history.replaceState({}, document.title, window.location.pathname);

    if (savedState && returnedState && savedState !== returnedState) {
      setMessageKind('error');
      setMessage('Security verification failed for Google sign-in. Please try again.');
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
    if (!googleConfig.clientId || busy || googleCallbackBusy) return;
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
        width: Math.min(380, gisContainerRef.current.offsetWidth || 340),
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
  const showOtpButton = otpConfigLoaded && mobileOtpEnabled && ['login', 'register'].includes(initialMode);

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
      setMessage('Enter the 6-digit verification code sent to your email.');
      return;
    }

    setBusy(true);
    setMessage('');
    try {
      const { data } = await api.post('/auth/verify-email-otp', {
        email: verifyPending.email,
        otp: code,
        rememberMe,
      });
      if (data?.success && data.accessToken) {
        setSession(data.accessToken, data.user);
        showToast(`Welcome, ${data.user.fullName}!`, 'success');
        navigate(safeRedirect);
      }
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'Invalid verification code.';
      setMessageKind('error');
      setMessage(msg);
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

  const handleSendMobileOtp = async (isResend = false) => {
    if (busy || (isResend && mobileCooldown > 0)) return;
    const cleaned = mobileNumber.replace(/\D/g, '');
    if (cleaned.length < 10) {
      setMessageKind('error');
      setMessage('Enter a valid 10-digit mobile number.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const { data } = await api.post('/auth/otp/request', {
        countryCode,
        phone: cleaned,
      });
      setOtpSent(true);
      setMaskedPhone(data?.maskedPhone || `${countryCode} ${cleaned}`);
      setMobileCooldown(Number(data?.cooldownSeconds || 60));
      setMessageKind('success');
      setMessage(data?.message || 'Verification OTP sent to your mobile number.');
    } catch (err: any) {
      if (err?.response?.data?.cooldownSeconds) {
        setMobileCooldown(Number(err.response.data.cooldownSeconds));
      }
      setMessageKind('error');
      setMessage(err?.response?.data?.error || 'Unable to send OTP. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleMobileOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpSent) {
      await handleSendMobileOtp(false);
      return;
    }
    if (busy) return;
    const cleanedOtp = smsOtpValue.replace(/\D/g, '');
    if (cleanedOtp.length !== 6) {
      setMessageKind('error');
      setMessage('Enter your 6-digit OTP code.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const { data } = await api.post('/auth/otp/verify', {
        countryCode,
        phone: mobileNumber.replace(/\D/g, ''),
        otp: cleanedOtp,
        rememberMe,
      });
      if (data?.success && data.accessToken) {
        setSession(data.accessToken, data.user);
        showToast(`Signed in as ${data.user.fullName}`, 'success');
        navigate(safeRedirect);
      }
    } catch (err: any) {
      setMessageKind('error');
      setMessage(err?.response?.data?.error || 'Invalid OTP code.');
    } finally {
      setBusy(false);
    }
  };

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;

    if (fields.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email.trim())) {
      setMessageKind('error');
      setMessage('Please enter a valid email address.');
      return;
    }

    if (initialMode === 'register' || initialMode === 'reset') {
      if (passwordDraft.length < 8 || !/[A-Za-z]/.test(passwordDraft) || !/[0-9]/.test(passwordDraft)) {
        setMessageKind('error');
        setMessage('Password must be at least 8 characters and include letters and numbers.');
        return;
      }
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
        initialMode === 'forgot'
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
        setMessage(data.message || `Enter the 6-digit code sent to ${data.maskedEmail}.`);
        window.setTimeout(() => otpInputRefs.current[0]?.focus(), 100);
        return;
      }

      if (data.accessToken) {
        setSession(data.accessToken, data.user);
        showToast(`Signed in as ${data.user.fullName}`, 'success');
        navigate(safeRedirect);
        return;
      }

      if (initialMode === 'forgot') {
        setResetEmailPrefill(String(fields.email || '').trim());
      }
      if (initialMode === 'reset') {
        showToast('Password updated! Please sign in with your new password.', 'success');
        navigate('/login');
        return;
      }

      setMessageKind('success');
      setMessage(data.message || 'Request completed.');
    } catch (error: any) {
      const errMsg =
        error?.response?.data?.error ||
        (error?.code === 'ERR_NETWORK'
          ? 'Network error. Please check your connection and try again.'
          : 'Unable to complete request. Please try again.');
      setMessageKind('error');
      setMessage(errMsg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout backTo={isCheckoutRedirect ? '/cart' : undefined}>
      {verifyPending ? (
        /* Email Verification 6-Digit Code Screen */
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setVerifyPending(null);
                setMessage('');
              }}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#800E30] hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" /> Change email
            </button>
            <span className="text-[12px] font-medium text-[#75645E] tabular-nums">
              Expires in {formatTimer(expiryTimer)}
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="w-10 h-10 rounded-lg bg-[#FAEEE7] text-[#800E30] flex items-center justify-center">
              <MailCheck className="w-5 h-5" />
            </div>
            <h1 className="font-sans text-[22px] sm:text-[24px] font-semibold text-[#292020] leading-tight">
              Verify your email
            </h1>
            <p className="text-[13px] sm:text-[14px] text-[#6B535A]">
              Enter the 6-digit code sent to <strong className="text-[#292020]">{verifyPending.maskedEmail}</strong>.
            </p>
          </div>

          <form onSubmit={verifyRegistrationOtp} className="space-y-4">
            <div className="grid grid-cols-6 gap-2">
              {otpDigits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    otpInputRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  autoComplete={idx === 0 ? 'one-time-code' : undefined}
                  maxLength={6}
                  aria-label={`Verification digit ${idx + 1}`}
                  value={digit}
                  onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                  className="h-12 text-center font-mono text-[18px] font-semibold text-[#292020] bg-white border border-[#DED2CA] rounded-[8px] focus:outline-none focus:border-[#800E30]"
                />
              ))}
            </div>

            {message && (
              <div
                role={messageKind === 'error' ? 'alert' : 'status'}
                className={`text-[13px] rounded-[8px] px-3 py-2.5 border ${
                  messageKind === 'error'
                    ? 'bg-[#FFF2F2] border-[#F3C6C9] text-[#B3263A]'
                    : messageKind === 'success'
                    ? 'bg-[#EEF8F1] border-[#CBE7D3] text-[#1F6E3D]'
                    : 'bg-[#FCF7F2] border-[#E5D1BA] text-[#4B3138]'
                }`}
              >
                {message}
              </div>
            )}

            <button
              type="submit"
              disabled={busy || otpDigits.join('').length !== 6}
              className="w-full h-12 rounded-[8px] bg-[#800E30] hover:bg-[#650B26] text-white text-[14px] sm:text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{busy ? 'Verifying...' : 'Verify & Create Account'}</span>
            </button>
          </form>

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#EFE6DF] text-[12px]">
            <span className="text-[#75645E]">Didn&apos;t receive the code?</span>
            <button
              type="button"
              disabled={busy || resendCooldown > 0}
              onClick={() => void handleResendRegistrationOtp()}
              className="font-semibold text-[#800E30] hover:underline inline-flex items-center gap-1 disabled:opacity-50 disabled:no-underline tabular-nums cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {resendCooldown > 0 ? `Resend (${resendCooldown}s)` : 'Resend OTP'}
            </button>
          </div>
        </div>
      ) : (
        /* Main Auth Screen (Login / Register / Mobile OTP / Forgot / Reset) */
        <div className="space-y-4">
          {/* Heading + Description */}
          <div className="space-y-1">
            <h1 className="font-sans text-[22px] sm:text-[24px] font-semibold text-[#292020] leading-tight">
              {titles[initialMode]}
            </h1>
            <p className="text-[13px] sm:text-[14px] text-[#6B535A] leading-snug">
              {subtitles[initialMode]}
            </p>
          </div>

          {/* Concise Checkout Preservation Message */}
          {isCheckoutRedirect && ['login', 'register', 'otp'].includes(initialMode) && (
            <div
              data-checkout-auth-notice="true"
              className="rounded-[8px] bg-[#FCF7F2] border border-[#E5D1BA] px-3 py-2 text-[12.5px] text-[#3B232A]"
            >
              <span>Sign in to continue your checkout.</span>
              {hasSavedItems && <span className="font-medium text-[#1F6E3D]"> Your cart items are saved.</span>}
            </div>
          )}

          {/* Google Sign-In & Optional Mobile OTP (clean buttons on Login & Register) */}
          {['login', 'register'].includes(initialMode) && (googleVisible || showOtpButton) && (
            <div className="space-y-2.5 pt-0.5">
              {googleVisible && (
                !isFirebaseConfigured && googleConfig.clientId && googleConfig.oauthCodeFlowReady ? (
                  <button
                    type="button"
                    disabled={busy || googleCallbackBusy}
                    onClick={startGoogleOAuthRedirect}
                    className="w-full h-[46px] px-4 rounded-[8px] border border-[#DADCE0] bg-white hover:bg-[#F8F9FA] text-[#1F1F1F] text-[14px] font-medium flex items-center justify-center gap-2.5 transition-colors disabled:opacity-55 cursor-pointer"
                  >
                    <GoogleLogoSvg />
                    <span>{googleCallbackBusy ? 'Signing in with Google...' : 'Continue with Google'}</span>
                  </button>
                ) : !isFirebaseConfigured && googleConfig.clientId ? (
                  <div className="space-y-1.5">
                    <div ref={gisContainerRef} className="min-h-[44px] flex justify-center" />
                    {!gisReady && !gisFailed && (
                      <div className="text-center text-[12px] text-[#75645E]">Loading Google Sign-In...</div>
                    )}
                    {gisFailed && (
                      <div className="text-[12px] text-[#B3263A]">
                        Unable to load Google Sign-In. Please check your connection or use email below.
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
                    className="w-full h-[46px] px-4 rounded-[8px] border border-[#DADCE0] bg-white hover:bg-[#F8F9FA] text-[#1F1F1F] text-[14px] font-medium flex items-center justify-center gap-2.5 transition-colors disabled:opacity-55 cursor-pointer"
                  >
                    <GoogleLogoSvg />
                    <span>Continue with Google</span>
                  </button>
                )
              )}

              {showOtpButton && (
                <Link
                  to={`/otp-login${redirectQuery}`}
                  className="w-full h-[46px] px-4 rounded-[8px] border border-[#DED2CA] bg-white hover:bg-[#FCF7F2] text-[#292020] text-[14px] font-medium flex items-center justify-center gap-2 transition-colors"
                >
                  <Smartphone className="w-4 h-4 text-[#800E30]" />
                  <span>Continue with Mobile OTP</span>
                </Link>
              )}

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-[#EFE6DF]" />
                <span className="mx-3 text-[12px] text-[#75645E]">Or continue with email</span>
                <div className="flex-grow border-t border-[#EFE6DF]" />
              </div>
            </div>
          )}

          {/* Dedicated Mobile OTP Flow */}
          {initialMode === 'otp' ? (
            otpConfigLoaded && !mobileOtpEnabled ? (
              <div className="space-y-4 pt-1">
                <div
                  role="status"
                  className="rounded-[8px] bg-[#FCF7F2] border border-[#E5D1BA] px-3.5 py-3 text-[13px] text-[#4B3138]"
                >
                  Mobile OTP sign-in is currently unavailable. Please sign in using your email or Google account.
                </div>
                <Link
                  to={`/login${redirectQuery}`}
                  className="w-full h-12 rounded-[8px] bg-[#800E30] hover:bg-[#650B26] text-white text-[14px] font-semibold flex items-center justify-center"
                >
                  Sign in with Email
                </Link>
              </div>
            ) : (
              <form onSubmit={handleMobileOtpSubmit} className="space-y-4">
                {!otpSent ? (
                  <div className="space-y-1.5">
                    <label htmlFor="otp-mobile-number" className="block text-[13.5px] font-medium text-[#292020]">
                      Mobile number
                    </label>
                    <div className="flex gap-2">
                      <select
                        aria-label="Country code"
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        className="h-12 px-2.5 rounded-[8px] border border-[#DED2CA] bg-white text-[15px] font-medium text-[#292020] focus:outline-none focus:border-[#800E30]"
                      >
                        <option value="+91">+91</option>
                        <option value="+1">+1</option>
                        <option value="+44">+44</option>
                        <option value="+65">+65</option>
                        <option value="+971">+971</option>
                      </select>
                      <input
                        id="otp-mobile-number"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel-national"
                        required
                        value={mobileNumber}
                        onChange={(e) => setMobileNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        placeholder="Enter 10-digit mobile number"
                        className="flex-1 h-12 px-3.5 rounded-[8px] border border-[#DED2CA] bg-white text-[16px] text-[#292020] focus:outline-none focus:border-[#800E30]"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-[12.5px]">
                      <span className="text-[#5B4048]">
                        Code sent to <strong>{maskedPhone}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setOtpSent(false);
                          setSmsOtpValue('');
                          setMessage('');
                        }}
                        className="font-medium text-[#800E30] hover:underline cursor-pointer"
                      >
                        Change mobile number
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="otp-code-input" className="block text-[13.5px] font-medium text-[#292020]">
                        6-digit OTP
                      </label>
                      <input
                        id="otp-code-input"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        required
                        value={smsOtpValue}
                        onChange={(e) => setSmsOtpValue(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="Enter 6-digit code"
                        className="w-full h-12 px-3.5 rounded-[8px] border border-[#DED2CA] bg-white text-[16px] font-mono tracking-widest text-[#292020] focus:outline-none focus:border-[#800E30]"
                      />
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={busy || mobileCooldown > 0}
                        onClick={() => void handleSendMobileOtp(true)}
                        className="text-[12.5px] font-semibold text-[#800E30] hover:underline disabled:opacity-50 tabular-nums cursor-pointer"
                      >
                        {mobileCooldown > 0 ? `Resend OTP (${mobileCooldown}s)` : 'Resend OTP'}
                      </button>
                    </div>
                  </div>
                )}

                {message && (
                  <div
                    role={messageKind === 'error' ? 'alert' : 'status'}
                    className={`text-[13px] rounded-[8px] px-3 py-2.5 border break-words ${
                      messageKind === 'error'
                        ? 'bg-[#FFF2F2] border-[#F3C6C9] text-[#B3263A]'
                        : messageKind === 'success'
                        ? 'bg-[#EEF8F1] border-[#CBE7D3] text-[#1F6E3D]'
                        : 'bg-[#FCF7F2] border-[#E5D1BA] text-[#4B3138]'
                    }`}
                  >
                    {message}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-12 rounded-[8px] bg-[#800E30] hover:bg-[#650B26] text-white text-[14px] sm:text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{busy ? 'Please wait...' : otpSent ? 'Verify & Sign In' : 'Send OTP'}</span>
                </button>
              </form>
            )
          ) : (
            /* Email / Password / Register / Forgot / Reset Form */
            <form onSubmit={submit} className="space-y-4" key={`${initialMode}-${resetOtpMode}`}>
              {initialMode === 'register' && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-fullname" className="block text-[13.5px] font-medium text-[#292020]">
                    Full name
                  </label>
                  <input
                    id="auth-fullname"
                    name="fullName"
                    type="text"
                    required
                    autoComplete="name"
                    placeholder="Enter your full name"
                    className="w-full h-[46px] px-3.5 rounded-[8px] border border-[#DED2CA] bg-white text-[16px] text-[#292020] placeholder:text-[#9E8B85] focus:outline-none focus:border-[#800E30]"
                  />
                </div>
              )}

              {(initialMode !== 'reset' || resetOtpMode) && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-email" className="block text-[13.5px] font-medium text-[#292020]">
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    name="email"
                    type="email"
                    inputMode="email"
                    required
                    defaultValue={initialMode === 'reset' ? resetEmailPrefill : undefined}
                    autoComplete="email"
                    placeholder="Enter your email"
                    className="w-full h-[46px] px-3.5 rounded-[8px] border border-[#DED2CA] bg-white text-[16px] text-[#292020] placeholder:text-[#9E8B85] focus:outline-none focus:border-[#800E30]"
                  />
                </div>
              )}

              {initialMode === 'register' && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-phone" className="block text-[13.5px] font-medium text-[#292020]">
                    Mobile number <span className="font-normal text-[#75645E]">(Optional)</span>
                  </label>
                  <input
                    id="auth-phone"
                    name="phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="Enter your mobile number"
                    className="w-full h-[46px] px-3.5 rounded-[8px] border border-[#DED2CA] bg-white text-[16px] text-[#292020] placeholder:text-[#9E8B85] focus:outline-none focus:border-[#800E30]"
                  />
                </div>
              )}

              {initialMode === 'reset' && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-medium text-[#5B4048]">
                      {resetOtpMode ? 'Verify via 6-digit email code' : 'Verify via reset token'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setResetOtpMode((v) => !v)}
                      className="text-[#800E30] font-medium hover:underline cursor-pointer"
                    >
                      {resetOtpMode ? 'Use link token' : 'Use 6-digit code'}
                    </button>
                  </div>
                  {resetOtpMode ? (
                    <div className="space-y-1.5">
                      <label htmlFor="reset-otp" className="block text-[13.5px] font-medium text-[#292020]">
                        6-digit reset code
                      </label>
                      <input
                        id="reset-otp"
                        name="otp"
                        inputMode="numeric"
                        required
                        pattern="[0-9]{6}"
                        placeholder="Enter 6-digit code"
                        className="w-full h-[46px] px-3.5 rounded-[8px] border border-[#DED2CA] bg-white text-[16px] font-mono tracking-widest text-[#292020] focus:outline-none focus:border-[#800E30]"
                      />
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <label htmlFor="reset-token" className="block text-[13.5px] font-medium text-[#292020]">
                        Reset token
                      </label>
                      <input
                        id="reset-token"
                        name="token"
                        required
                        defaultValue={urlToken}
                        className="w-full h-[46px] px-3.5 rounded-[8px] border border-[#DED2CA] bg-white text-[16px] font-mono text-[#292020] focus:outline-none focus:border-[#800E30]"
                      />
                    </div>
                  )}
                </div>
              )}

              {['login', 'register', 'reset'].includes(initialMode) && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-password" className="block text-[13.5px] font-medium text-[#292020]">
                    {initialMode === 'reset' ? 'New password' : 'Password'}
                  </label>
                  <div className="relative">
                    <input
                      id="auth-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={initialMode === 'login' ? undefined : 8}
                      value={passwordDraft}
                      onChange={(e) => setPasswordDraft(e.target.value)}
                      autoComplete={initialMode === 'login' ? 'current-password' : 'new-password'}
                      placeholder={initialMode === 'login' ? 'Enter your password' : 'Create a password'}
                      className="w-full h-[46px] pl-3.5 pr-12 rounded-[8px] border border-[#DED2CA] bg-white text-[16px] text-[#292020] placeholder:text-[#9E8B85] focus:outline-none focus:border-[#800E30]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-md text-[#75645E] hover:text-[#800E30] flex items-center justify-center cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
                    </button>
                  </div>

                  {(initialMode === 'register' || initialMode === 'reset') && (
                    <p className="text-[12px] text-[#6B535A]">
                      Use at least 8 characters with letters and numbers.
                    </p>
                  )}

                  {(initialMode === 'register' || initialMode === 'reset') && passwordDraft.length > 0 && (
                    <div className="space-y-1 pt-0.5">
                      <div className="flex items-center justify-between text-[11.5px]">
                        <span className="text-[#75645E]">Strength</span>
                        <span className="font-medium" style={{ color: strength.color }}>
                          {strength.label}
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1 h-1">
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
                <div className="space-y-1.5">
                  <label htmlFor="auth-confirm-password" className="block text-[13.5px] font-medium text-[#292020]">
                    {initialMode === 'reset' ? 'Confirm new password' : 'Confirm password'}
                  </label>
                  <div className="relative">
                    <input
                      id="auth-confirm-password"
                      name="confirmPassword"
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={confirmPasswordDraft}
                      onChange={(e) => setConfirmPasswordDraft(e.target.value)}
                      autoComplete="new-password"
                      placeholder="Re-enter password"
                      className="w-full h-[46px] pl-3.5 pr-12 rounded-[8px] border border-[#DED2CA] bg-white text-[16px] text-[#292020] placeholder:text-[#9E8B85] focus:outline-none focus:border-[#800E30]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((s) => !s)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-md text-[#75645E] hover:text-[#800E30] flex items-center justify-center cursor-pointer"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-[18px] h-[18px]" />
                      ) : (
                        <Eye className="w-[18px] h-[18px]" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              {initialMode === 'login' && (
                <div className="flex items-center justify-between text-[13px]">
                  <label className="inline-flex items-center gap-2 text-[#4B3138] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 accent-[#800E30] rounded"
                    />
                    <span>Remember me</span>
                  </label>
                  <Link to="/forgot-password" className="font-medium text-[#800E30] hover:underline">
                    Forgot password?
                  </Link>
                </div>
              )}

              {initialMode === 'register' && (
                <p className="text-[12px] text-[#6B535A] leading-relaxed">
                  By creating an account, you agree to our{' '}
                  <Link to="/terms-and-conditions" className="text-[#800E30] hover:underline">
                    Terms &amp; Conditions
                  </Link>{' '}
                  and{' '}
                  <Link to="/privacy-policy" className="text-[#800E30] hover:underline">
                    Privacy Policy
                  </Link>
                  .
                </p>
              )}

              {message && (
                <div
                  role={messageKind === 'error' ? 'alert' : 'status'}
                  className={`text-[13px] rounded-[8px] px-3 py-2.5 border break-words ${
                    messageKind === 'error'
                      ? 'bg-[#FFF2F2] border-[#F3C6C9] text-[#B3263A]'
                      : messageKind === 'success'
                      ? 'bg-[#EEF8F1] border-[#CBE7D3] text-[#1F6E3D]'
                      : 'bg-[#FCF7F2] border-[#E5D1BA] text-[#4B3138]'
                  }`}
                >
                  <div>{message}</div>
                  {initialMode === 'forgot' && messageKind === 'success' && (
                    <div className="mt-1.5">
                      <Link
                        to={`/reset-password${resetEmailPrefill ? `?email=${encodeURIComponent(resetEmailPrefill)}` : ''}`}
                        className="font-semibold text-[#800E30] hover:underline"
                      >
                        Enter 6-digit reset code →
                      </Link>
                    </div>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full h-12 rounded-[8px] bg-[#800E30] hover:bg-[#650B26] text-white text-[14px] sm:text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {busy
                    ? 'Please wait...'
                    : initialMode === 'login'
                    ? 'Sign In'
                    : initialMode === 'register'
                    ? 'Create Account'
                    : initialMode === 'forgot'
                    ? 'Send Reset Link'
                    : 'Reset Password'}
                </span>
              </button>
            </form>
          )}

          {/* Secondary Account / Mode Switch Footer */}
          <div className="pt-3 border-t border-[#EFE6DF] text-center text-[13px] text-[#5B4048]">
            {initialMode === 'login' ? (
              <span>
                New customer?{' '}
                <Link to={`/register${redirectQuery}`} className="font-semibold text-[#800E30] hover:underline">
                  Create an account
                </Link>
              </span>
            ) : initialMode === 'forgot' ? (
              <Link to={`/login${redirectQuery}`} className="font-semibold text-[#800E30] hover:underline">
                Back to Sign In
              </Link>
            ) : (
              <span>
                Already have an account?{' '}
                <Link to={`/login${redirectQuery}`} className="font-semibold text-[#800E30] hover:underline">
                  Sign In
                </Link>
              </span>
            )}
          </div>
        </div>
      )}
    </AuthLayout>
  );
}
