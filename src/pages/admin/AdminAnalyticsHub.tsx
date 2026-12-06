import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, RefreshCw, Search, Users, Eye, Clock3, LogIn } from 'lucide-react';
import { api } from '../../services/api';

type AnalyticsData = { summary: { visitors: number; loggedInVisitors: number; logins: number; loggedInUsers: number; views: number; avgDurationSeconds: number }; products: any[]; categories: any[]; sessions: any[] };
const durationLabel = (seconds: number) => `${Math.floor(seconds / 60)}m ${seconds % 60}s`;

export const AdminAnalyticsHub: React.FC<{ showToast: (message: string, type?: any) => void }> = ({ showToast }) => {
  const [days, setDays] = useState(30);
  const [group, setGroup] = useState<'products' | 'categories' | 'visitors'>('products');
  const [query, setQuery] = useState('');
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    try { const res = await api.get('/admin/analytics', { params: { days } }); setData(res.data); }
    catch { showToast('Unable to load storefront analytics.', 'error'); }
    finally { setLoading(false); }
  }, [days, showToast]);
  useEffect(() => { void load(); }, [load]);
  const summary = data?.summary;
  const list = useMemo(() => {
    const base = group === 'products' ? data?.products || [] : group === 'categories' ? data?.categories || [] : data?.sessions || [];
    const q = query.toLowerCase();
    return base.filter((x: any) => !q || (group === 'visitors' ? `${x.visitor?.fullName || 'Guest'} ${x.visitor?.email || ''} ${x.events.map((e: any) => e.name || e.path || '').join(' ')}` : x.name).toLowerCase().includes(q));
  }, [data, group, query]);
  const exportCsv = () => {
    const headers = group === 'visitors' ? ['Visitor','Email','Logged in','Views','Time on product pages','First seen'] : ['Name','Views','Unique visitors','Logged-in views','Time on page'];
    const rows = list.map((x: any) => group === 'visitors' ? [x.visitor?.fullName || 'Guest', x.visitor?.email || '', x.visitor ? 'Yes' : 'No', x.views, durationLabel(x.durationSeconds), x.firstSeenAt] : [x.name, x.views, x.uniqueVisitors, x.loggedInViews, durationLabel(x.durationSeconds)]);
    const escape = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const blob = new Blob([[headers, ...rows].map((r) => r.map(escape).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `aarini-${group}-analytics.csv`; link.click(); URL.revokeObjectURL(link.href);
  };
  const cards = [
    { label: 'Visitors', value: summary?.visitors || 0, icon: <Users className="w-4 h-4"/> },
    { label: 'Logged-in visitors', value: summary?.loggedInVisitors || 0, icon: <LogIn className="w-4 h-4"/> },
    { label: 'Storefront page views', value: summary?.views || 0, icon: <Eye className="w-4 h-4"/> },
    { label: 'Avg. visit time', value: durationLabel(summary?.avgDurationSeconds || 0), icon: <Clock3 className="w-4 h-4"/> },
  ];
  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-serif text-2xl text-[#7A0E2E]">Storefront Analytics</h2><p className="text-xs text-[#8C6D75] mt-1">Product and category visits, time on product pages, and signed-in activity.</p></div><div className="flex gap-2"><select value={days} onChange={(e) => setDays(Number(e.target.value))} className="aarini-input text-xs py-2 w-auto"><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select><button onClick={() => void load()} className="aarini-btn-outline px-3 py-2 text-xs inline-flex items-center gap-2"><RefreshCw className="w-3.5 h-3.5"/> Refresh</button></div></div>
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">{cards.map((c) => <div key={c.label} className="aarini-card p-4"><div className="flex items-center justify-between text-[#8C6D75]"><span className="text-[11px] uppercase tracking-wide">{c.label}</span>{c.icon}</div><div className="mt-2 text-2xl font-semibold text-[#7A0E2E]">{c.value}</div></div>)}</div>
    <div className="grid grid-cols-2 gap-3"><div className="aarini-card p-4"><div className="text-[11px] uppercase tracking-wide text-[#8C6D75]">Successful logins</div><div className="mt-1 text-2xl font-semibold text-[#7A0E2E]">{summary?.logins || 0}</div><div className="text-[11px] text-[#8C6D75]">{summary?.loggedInUsers || 0} unique signed-in users</div></div><div className="aarini-card p-4"><div className="text-[11px] uppercase tracking-wide text-[#8C6D75]">Signed-in visit share</div><div className="mt-1 text-2xl font-semibold text-[#7A0E2E]">{summary?.visitors ? Math.round((summary.loggedInVisitors / summary.visitors) * 100) : 0}%</div><div className="text-[11px] text-[#8C6D75]">Visitors with an account session</div></div></div>
    <div className="aarini-card overflow-hidden"><div className="p-4 border-b border-[#EFE6DF] flex flex-wrap gap-3 items-center justify-between"><div className="flex rounded-lg bg-[#FBF7F3] p-1 gap-1">{([['products','Products'],['categories','Categories'],['visitors','Visitor list']] as const).map(([key,label]) => <button key={key} onClick={() => setGroup(key)} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${group === key ? 'bg-white text-[#7A0E2E] shadow-sm' : 'text-[#775F63]'}`}>{label}</button>)}</div><button onClick={exportCsv} className="aarini-btn-outline px-3 py-2 text-xs">Export CSV</button></div>
      <div className="p-4 flex items-center gap-2"><div className="relative"><Search className="w-4 h-4 absolute left-3 top-2.5 text-[#8C6D75]"/><input value={query} onChange={(e) => setQuery(e.target.value)} className="aarini-input pl-9 py-2 text-xs w-72" placeholder={group === 'visitors' ? 'Search visitor or viewed item' : `Search ${group}`}/></div><span className="text-[11px] text-[#8C6D75]">{list.length} records</span></div>
      <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="bg-[#FBF7F3] text-[#765E63]"><tr>{(group === 'visitors' ? ['Visitor','Views','Product time','Activity'] : ['Name','Views','Unique visitors','Signed-in views','Product page time']).map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead><tbody>{loading ? <tr><td colSpan={5} className="p-8 text-center text-[#8C6D75]">Loading analytics…</td></tr> : list.length ? list.map((x: any, i: number) => group === 'visitors' ? <tr key={x.sessionId} className="border-t border-[#F1EAE5] align-top"><td className="px-4 py-3"><div className="font-semibold">{x.visitor?.fullName || 'Guest visitor'}</div><div className="text-[10px] text-[#8C6D75]">{x.visitor?.email || 'Not signed in'} · {new Date(x.firstSeenAt).toLocaleString()}</div></td><td className="px-4 py-3 font-semibold">{x.views}</td><td className="px-4 py-3">{durationLabel(x.durationSeconds)}</td><td className="px-4 py-3"><div className="space-y-1.5">{x.events.slice().reverse().slice(0, 6).map((e: any, j: number) => <div key={j} className="text-[10px] text-[#675159]">{e.eventType === 'view' ? <span className="font-semibold">Viewed</span> : e.eventType === 'login' ? <span className="font-semibold">Signed in</span> : <span>Spent {durationLabel(e.durationSeconds)} on</span>} {e.name || e.path || 'storefront'} <span className="text-[#9B858A]">· {new Date(e.createdAt).toLocaleString()}</span></div>)}</div></td></tr> : <tr key={`${x.entityType}-${x.entityId}-${i}`} className="border-t border-[#F1EAE5]"><td className="px-4 py-3 font-semibold">{x.name}</td><td className="px-4 py-3">{x.views}</td><td className="px-4 py-3">{x.uniqueVisitors}</td><td className="px-4 py-3">{x.loggedInViews}</td><td className="px-4 py-3">{durationLabel(x.durationSeconds)}</td></tr>) : <tr><td colSpan={5} className="p-8 text-center text-[#8C6D75]">{data?.summary.views ? 'No matching records.' : 'No visit data yet. New views will appear as customers browse the storefront.'}</td></tr>}</tbody></table></div>
    </div>
    <div className="text-[11px] text-[#8C6D75] inline-flex items-center gap-1.5"><BarChart3 className="w-3.5 h-3.5"/> Visitor counts use a temporary session identifier. Signed-in activity is associated with the account that was active when the page was viewed.</div>
  </div>;
};
