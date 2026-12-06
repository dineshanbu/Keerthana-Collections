import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
export function EmailStatus() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const load = () => api.get('/admin/email-status').then(r => { setData(r.data); setError(''); }).catch(() => setError('Unable to load email delivery status.'));
  useEffect(() => { void load(); }, []);
  return <section className="aarini-card p-5 space-y-4"><h2 className="font-serif text-xl">Email Notifications</h2>
    <p>{data ? data.configured ? 'SMTP configured. Queued emails are processed automatically.' : 'SMTP setup required. Emails remain queued until delivery is configured.' : 'Loading…'}</p>
    <button type="button" className="aarini-btn-outline px-4 py-2" onClick={() => void load()}>Refresh delivery status</button>
    {error && <p role="alert">{error}</p>}
    <div className="overflow-auto"><table className="w-full text-sm"><thead><tr><th className="text-left">Recipient</th><th className="text-left">Subject</th><th className="text-left">Status</th></tr></thead><tbody>{data?.messages.map((m: any) => <tr key={m.id} className="border-t"><td className="p-2">{m.recipient}</td><td>{m.subject}</td><td>{m.status} {m.lastError && `(${m.lastError})`}</td></tr>)}</tbody></table></div>
  </section>;
}
