import React, { useEffect, useState } from 'react';
import { CheckCircle2, Globe, KeyRound, ShieldCheck, XCircle } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';

export const AdminAuthSettingsView: React.FC = () => {
  const { showToast } = useApp();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusLabel, setStatusLabel] = useState('Not Configured');
  const [hasClientSecret, setHasClientSecret] = useState(false);
  const [clientSecretMasked, setClientSecretMasked] = useState('');
  const [firebaseConfigured, setFirebaseConfigured] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);

  const [form, setForm] = useState({
    enabled: false,
    clientId: '',
    clientSecret: '',
    clearClientSecret: false,
    authorizedOrigins: 'http://localhost:5000',
    redirectUri: 'http://localhost:5000/login',
  });

  const loadSettings = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/auth-settings');
      if (data?.success && data.settings) {
        const s = data.settings;
        setStatusLabel(s.statusLabel || 'Not Configured');
        setHasClientSecret(Boolean(s.hasClientSecret));
        setClientSecretMasked(s.clientSecretMasked || '');
        setFirebaseConfigured(Boolean(s.firebaseConfigured));
        setUpdatedAt(s.updatedAt || null);
        setForm({
          enabled: Boolean(s.enabled),
          clientId: s.clientId || '',
          clientSecret: '',
          clearClientSecret: false,
          authorizedOrigins: s.authorizedOrigins || window.location.origin,
          redirectUri: s.redirectUri || `${window.location.origin}/login`,
        });
      }
    } catch {
      showToast('Unable to load Authentication Settings.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSettings();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const { data } = await api.put('/admin/auth-settings', {
        enabled: form.enabled,
        clientId: form.clientId,
        clientSecret: form.clientSecret || undefined,
        clearClientSecret: form.clearClientSecret,
        authorizedOrigins: form.authorizedOrigins,
        redirectUri: form.redirectUri,
      });
      if (data?.success) {
        showToast(data.message || 'Authentication settings updated!', 'success');
        await loadSettings();
      }
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Could not save Authentication Settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleImportGoogleJson = (rawText: string) => {
    try {
      const parsed = JSON.parse(rawText);
      const web = parsed?.web || parsed?.installed || parsed;
      if (!web?.client_id) {
        showToast('JSON does not contain a valid web.client_id field.', 'error');
        return;
      }
      setForm((prev) => ({
        ...prev,
        enabled: true,
        clientId: String(web.client_id || ''),
        clientSecret: String(web.client_secret || prev.clientSecret || ''),
        clearClientSecret: false,
        authorizedOrigins: Array.isArray(web.javascript_origins)
          ? web.javascript_origins.join(', ')
          : prev.authorizedOrigins,
        redirectUri: Array.isArray(web.redirect_uris)
          ? String(web.redirect_uris[0] || prev.redirectUri)
          : prev.redirectUri,
      }));
      showToast('Imported Google OAuth JSON — click Save Google Auth Settings to apply.', 'success');
    } catch {
      showToast('Could not parse JSON. Paste the full Google OAuth credentials JSON.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="aarini-card p-5 bg-[#FFFDFB] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-xl sm:text-2xl font-bold text-[#800E30] flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-[#D4A15A]" /> Authentication Settings
          </h2>
          <p className="text-xs text-[#6B535A] mt-0.5">
            Configure Google OAuth Sign-In for customer storefront accounts with AES-256 encrypted secret storage.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
              statusLabel.includes('Enabled')
                ? 'bg-[#EEF9F1] border border-[#B6DFC2] text-[#1F6E3D]'
                : statusLabel === 'Disabled'
                ? 'bg-[#FAEEE7] border border-[#E5C9BE] text-[#800E30]'
                : 'bg-[#FFF5E8] border border-[#E6C79C] text-[#8A5A17]'
            }`}
          >
            {statusLabel.includes('Enabled') ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : (
              <XCircle className="w-3.5 h-3.5" />
            )}
            <span>{statusLabel}</span>
          </span>
        </div>
      </div>

      {loading ? (
        <div className="h-64 aarini-card aarini-skeleton" />
      ) : (
        <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 aarini-card p-5 space-y-4 bg-[#FFFDFB] text-xs">
            <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#FCF7F2] border border-[#E5D1BA]">
              <div>
                <div className="font-semibold text-sm text-[#800E30]">Enable Google Sign-In on Customer Login</div>
                <div className="text-[11px] text-[#6B535A] mt-0.5">
                  When disabled or unconfigured, the &ldquo;Continue with Google&rdquo; button is cleanly hidden on storefront pages.
                </div>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-[#800E30]">
                <input
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                  className="w-4 h-4 accent-[#800E30]"
                />
                <span>{form.enabled ? 'Enabled' : 'Disabled'}</span>
              </label>
            </div>

            <div className="flex items-center justify-between gap-2 pb-1">
              <span className="text-[11px] text-[#6B535A]">
                Paste fields manually or import your downloaded Google OAuth JSON:
              </span>
              <div className="flex items-center gap-2">
                <label className="aarini-btn-outline px-3 py-1.5 text-[11px] font-semibold cursor-pointer bg-white">
                  Upload JSON
                  <input
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (file) handleImportGoogleJson(await file.text());
                      e.target.value = '';
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const pasted = window.prompt('Paste your Google Cloud OAuth 2.0 Web Client JSON:');
                    if (pasted) handleImportGoogleJson(pasted);
                  }}
                  className="aarini-btn-soft px-3 py-1.5 text-[11px] font-semibold"
                >
                  Paste JSON
                </button>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[#5B4048] mb-1">Google OAuth Client ID</label>
              <input
                value={form.clientId}
                onChange={(e) => setForm({ ...form, clientId: e.target.value })}
                placeholder="1234567890-xxxxxxxx.apps.googleusercontent.com"
                className="aarini-input text-xs font-mono"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block font-semibold text-[#5B4048]">
                  Google Client Secret <span className="font-normal text-[#8C6D75]">(Encrypted at rest, optional for GIS)</span>
                </label>
                {hasClientSecret && (
                  <span className="text-[11px] text-[#1F6E3D] font-semibold">Saved: {clientSecretMasked}</span>
                )}
              </div>
              <input
                type="password"
                value={form.clientSecret}
                onChange={(e) => setForm({ ...form, clientSecret: e.target.value, clearClientSecret: false })}
                placeholder={hasClientSecret ? 'Leave blank to keep existing encrypted secret' : 'Enter OAuth client secret'}
                className="aarini-input text-xs font-mono"
              />
              {hasClientSecret && (
                <label className="inline-flex items-center gap-1.5 mt-1.5 text-[11px] text-[#B3263A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.clearClientSecret}
                    onChange={(e) => setForm({ ...form, clearClientSecret: e.target.checked, clientSecret: '' })}
                    className="accent-[#B3263A]"
                  />
                  <span>Clear stored client secret</span>
                </label>
              )}
            </div>

            <div>
              <label className="block font-semibold text-[#5B4048] mb-1">Authorized JavaScript Origins</label>
              <input
                value={form.authorizedOrigins}
                onChange={(e) => setForm({ ...form, authorizedOrigins: e.target.value })}
                placeholder="https://yourdomain.com, http://localhost:5000"
                className="aarini-input text-xs font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#5B4048] mb-1">Authorized Redirect URI</label>
              <input
                value={form.redirectUri}
                onChange={(e) => setForm({ ...form, redirectUri: e.target.value })}
                placeholder="https://yourdomain.com/login"
                className="aarini-input text-xs font-mono"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              {updatedAt ? (
                <span className="text-[11px] text-[#75645E]">
                  Last saved: {new Date(updatedAt).toLocaleString('en-IN')}
                </span>
              ) : (
                <span />
              )}
              <button
                type="submit"
                disabled={saving}
                className="aarini-btn-primary px-5 py-2.5 text-xs font-semibold disabled:opacity-50"
              >
                {saving ? 'Saving…' : 'Save Google Auth Settings'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 aarini-card p-5 space-y-3 bg-[#FFFBF6] text-xs">
            <h3 className="font-serif text-base font-bold text-[#800E30] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#D4A15A]" /> Security & Setup Checklist
            </h3>
            <ul className="space-y-2 text-[#4B3138] leading-relaxed list-disc pl-4">
              <li>Backend strictly validates Google ID tokens against Google&apos;s public JWKS, issuer, audience, expiry, and verified email status.</li>
              <li>Google Sign-In cannot create administrator access. It can authenticate an existing administrator only when the verified Google email matches that account.</li>
              <li>Client secrets are encrypted with AES-256-GCM on the server and never sent back to browser responses.</li>
              <li>Firebase Auth fallback status: <strong>{firebaseConfigured ? 'Configured in .env' : 'Using direct Google Identity Services'}</strong>.</li>
            </ul>
            <div className="rounded-xl bg-[#FAEEE7] border border-[#E5C9BE] p-3 flex items-start gap-2 text-[11px] text-[#5B4048]">
              <Globe className="w-4 h-4 text-[#800E30] shrink-0 mt-0.5" />
              <span>
                In Google Cloud Console &rarr; APIs &amp; Services &rarr; Credentials, add <code>{window.location.origin}</code> under Authorized JavaScript origins.
              </span>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};
