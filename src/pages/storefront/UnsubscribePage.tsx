import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, MailX } from 'lucide-react';
import { StoreLayout } from '../../components/layout/StoreLayout';
import { LotusMark } from '../../components/common/BrandElements';
import { api } from '../../services/api';

export const UnsubscribePage: React.FC = () => {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [status, setStatus] = useState<'loading' | 'done' | 'error'>(token ? 'loading' : 'error');
  const [message, setMessage] = useState(
    token
      ? 'Updating your email communication preferences…'
      : 'No unsubscribe token provided. Signed-in customers can manage preferences in their Account Profile.'
  );
  const [maskedEmail, setMaskedEmail] = useState('');

  useEffect(() => {
    if (!token) return;
    let active = true;
    api
      .post('/unsubscribe', { token })
      .then(({ data }) => {
        if (!active) return;
        setStatus('done');
        setMaskedEmail(data?.email || '');
        setMessage(
          data?.message ||
            'You have been unsubscribed from Keerthana Collections promotional emails. Essential order and security emails remain active.'
        );
      })
      .catch((err: any) => {
        if (!active) return;
        setStatus('error');
        setMessage(err?.response?.data?.error || 'This unsubscribe link is invalid or has expired.');
      });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <StoreLayout>
      <main className="max-w-lg mx-auto px-4 py-14 pb-24">
        <div className="aarini-card p-7 sm:p-9 text-center space-y-4 bg-[#FFFDFB]">
          <LotusMark className="w-8 h-5 mx-auto" />
          <div className="w-12 h-12 rounded-full bg-[#FAEEE7] border border-[#E5D1BA] text-[#800E30] flex items-center justify-center mx-auto">
            {status === 'done' ? <CheckCircle2 className="w-6 h-6 text-[#1F6E3D]" /> : <MailX className="w-6 h-6" />}
          </div>
          <h1 className="font-serif text-2xl font-bold text-[#800E30]">
            {status === 'done' ? 'Promotional Emails Unsubscribed' : status === 'loading' ? 'Processing Request…' : 'Email Preferences'}
          </h1>
          {maskedEmail && (
            <p className="text-xs font-semibold text-[#5B4048]">Account: {maskedEmail}</p>
          )}
          <p className="text-sm text-[#4B3138] leading-relaxed">{message}</p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link to="/account/profile" className="aarini-btn-primary px-5 py-2.5 text-xs font-semibold">
              Manage All Preferences
            </Link>
            <Link to="/" className="aarini-btn-outline px-5 py-2.5 text-xs font-semibold">
              Return to Store
            </Link>
          </div>
        </div>
      </main>
    </StoreLayout>
  );
};
