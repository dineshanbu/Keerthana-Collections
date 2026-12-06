import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, RefreshCw, Search } from 'lucide-react';
import { api, formatINR } from '../../services/api';

type InventoryProduct = { id: number; name: string; sku: string; categoryName: string; stockQuantity: number; lowStockThreshold: number; status: string; sellingPrice: number };

export const AdminInventoryHub: React.FC<{ showToast: (message: string, type?: any) => void; onUpdated: () => void }> = ({ showToast, onUpdated }) => {
  const [products, setProducts] = useState<InventoryProduct[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [query, setQuery] = useState('');
  const [stockFilter, setStockFilter] = useState('all');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/inventory');
      setProducts(data.products || []);
      setTransactions(data.transactions || []);
      setDrafts(Object.fromEntries((data.products || []).map((p: InventoryProduct) => [p.id, String(p.stockQuantity)])));
    } catch { showToast('Unable to load inventory.', 'error'); }
    finally { setLoading(false); }
  }, [showToast]);
  useEffect(() => { void load(); }, [load]);
  const lowCount = products.filter((p) => p.stockQuantity > 0 && p.stockQuantity <= p.lowStockThreshold).length;
  const outCount = products.filter((p) => p.stockQuantity <= 0).length;
  const units = products.reduce((n, p) => n + p.stockQuantity, 0);
  const rows = useMemo(() => products.filter((p) => {
    const q = query.toLowerCase();
    const matches = !q || `${p.name} ${p.sku} ${p.categoryName}`.toLowerCase().includes(q);
    const stockMatches = stockFilter === 'all' || (stockFilter === 'low' && p.stockQuantity > 0 && p.stockQuantity <= p.lowStockThreshold) || (stockFilter === 'out' && p.stockQuantity <= 0) || (stockFilter === 'available' && p.stockQuantity > p.lowStockThreshold);
    return matches && stockMatches;
  }), [products, query, stockFilter]);
  const saveStock = async (p: InventoryProduct) => {
    const quantity = Number(drafts[p.id]);
    if (!Number.isInteger(quantity) || quantity < 0) { showToast('Enter a whole number of zero or more.', 'error'); return; }
    if (quantity === p.stockQuantity) return;
    setBusyId(p.id);
    try {
      await api.patch(`/admin/products/${p.id}/status`, { stockQuantity: quantity });
      showToast(`Stock updated for ${p.name}.`, 'success');
      await load();
      onUpdated();
    } catch (err: any) { showToast(err?.response?.data?.error || 'Unable to update stock.', 'error'); }
    finally { setBusyId(null); }
  };
  return <div className="space-y-5">
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
      {[['Total products', products.length], ['Units in stock', units], ['Low stock', lowCount], ['Out of stock', outCount]].map(([label, value]) => <div key={label} className="aarini-card p-4"><div className="text-[11px] uppercase tracking-wide text-[#8C6D75]">{label}</div><div className="mt-1 text-2xl font-semibold text-[#7A0E2E]">{value}</div></div>)}
    </div>
    <div className="aarini-card overflow-hidden">
      <div className="p-4 border-b border-[#EFE6DF] flex flex-wrap items-center gap-2.5 justify-between">
        <div><h2 className="font-serif text-xl text-[#7A0E2E]">Stock on hand</h2><p className="text-xs text-[#8C6D75] mt-1">Saved quantities update product availability across the storefront.</p></div>
        <button onClick={() => void load()} className="aarini-btn-outline px-3 py-2 text-xs inline-flex items-center gap-2"><RefreshCw className="w-3.5 h-3.5"/> Refresh</button>
      </div>
      <div className="p-4 flex flex-wrap gap-2">
        <div className="relative"><Search className="w-4 h-4 absolute left-3 top-2.5 text-[#8C6D75]"/><input value={query} onChange={(e) => setQuery(e.target.value)} className="aarini-input pl-9 py-2 text-xs w-64" placeholder="Search product, SKU, category"/></div>
        <select className="aarini-input py-2 text-xs w-auto" value={stockFilter} onChange={(e) => setStockFilter(e.target.value)}><option value="all">All stock</option><option value="low">Low stock</option><option value="out">Out of stock</option><option value="available">Healthy stock</option></select>
      </div>
      <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="bg-[#FBF7F3] text-[#765E63]"><tr>{['Product / SKU','Category','Price','Available','Alert at','Update stock'].map((x) => <th key={x} className="px-4 py-3 font-semibold">{x}</th>)}</tr></thead><tbody>{loading ? <tr><td colSpan={6} className="p-8 text-center text-[#8C6D75]">Loading inventory…</td></tr> : rows.length ? rows.map((p) => <tr key={p.id} className="border-t border-[#F1EAE5]"><td className="px-4 py-3"><div className="font-semibold text-[#321E24]">{p.name}</div><div className="text-[10px] text-[#8C6D75]">{p.sku} · {p.status}</div></td><td className="px-4 py-3">{p.categoryName}</td><td className="px-4 py-3">{formatINR(p.sellingPrice)}</td><td className="px-4 py-3"><span className={`inline-flex items-center gap-1 font-semibold ${p.stockQuantity <= 0 ? 'text-red-700' : p.stockQuantity <= p.lowStockThreshold ? 'text-amber-700' : 'text-green-700'}`}>{p.stockQuantity <= p.lowStockThreshold && <AlertTriangle className="w-3.5 h-3.5"/>}{p.stockQuantity}</span></td><td className="px-4 py-3">{p.lowStockThreshold}</td><td className="px-4 py-3"><div className="flex gap-2"><input type="number" min="0" step="1" value={drafts[p.id] ?? p.stockQuantity} onChange={(e) => setDrafts((d) => ({ ...d, [p.id]: e.target.value }))} className="aarini-input w-24 py-1.5 text-xs"/><button disabled={busyId === p.id || Number(drafts[p.id]) === p.stockQuantity} onClick={() => void saveStock(p)} className="aarini-btn-primary px-2.5 py-1.5 text-xs inline-flex gap-1 items-center disabled:opacity-40"><Check className="w-3 h-3"/> Save</button></div></td></tr>) : <tr><td colSpan={6} className="p-8 text-center text-[#8C6D75]">No products match this filter.</td></tr>}</tbody></table></div>
    </div>
    <div className="aarini-card p-4 space-y-3"><div><h2 className="font-serif text-xl text-[#7A0E2E]">Recent stock movements</h2><p className="text-xs text-[#8C6D75] mt-1">Latest stock changes, including orders and admin adjustments.</p></div>{transactions.length ? <div className="divide-y divide-[#F1EAE5]">{transactions.slice(0, 12).map((t) => <div key={t.id} className="py-2.5 flex flex-wrap gap-3 justify-between text-xs"><span className="font-medium">{t.product?.name || `Product #${t.productId}`} <span className="text-[#8C6D75]">· {t.reason.replaceAll('_', ' ')}</span></span><span className={t.changeQuantity > 0 ? 'text-green-700 font-semibold' : 'text-[#7A0E2E] font-semibold'}>{t.changeQuantity > 0 ? '+' : ''}{t.changeQuantity} units <span className="text-[#8C6D75] font-normal">· {new Date(t.createdAt).toLocaleString()}</span></span></div>)}</div> : <p className="text-xs text-[#8C6D75]">No stock movements recorded yet.</p>}</div>
  </div>;
};
