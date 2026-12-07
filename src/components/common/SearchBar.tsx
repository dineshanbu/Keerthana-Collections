import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Clock, Loader2, Search, Sparkles, TrendingUp, X } from 'lucide-react';
import { api, formatINR } from '../../services/api';
import { useApp } from '../../context/AppContext';
import type { Product } from '../../types';
import { SareeImage } from './BrandElements';

const RECENT_SEARCH_KEY = 'keerthana_recent_searches';

function loadRecentSearches(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCH_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((s) => typeof s === 'string' && s.trim()).slice(0, 6) : [];
  } catch {
    return [];
  }
}

function saveRecentSearch(term: string) {
  const clean = term.trim();
  if (!clean) return;
  try {
    const prev = loadRecentSearches().filter((s) => s.toLowerCase() !== clean.toLowerCase());
    window.localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify([clean, ...prev].slice(0, 6)));
  } catch {
    // ignore storage limits
  }
}

export const SearchBar: React.FC<{
  initialValue?: string;
  placeholder?: string;
  onSearchSubmit?: (query: string) => void;
  className?: string;
}> = ({
  initialValue = '',
  placeholder = 'Search sarees, Banarasi, Kanchipuram, silk, SKU...',
  onSearchSubmit,
  className = '',
}) => {
  const navigate = useNavigate();
  const { categories } = useApp();
  const [query, setQuery] = useState(initialValue);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<Product[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => loadRecentSearches());
  const containerRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<number | null>(null);
  const reqSeqRef = useRef(0);

  useEffect(() => {
    setQuery(initialValue);
  }, [initialValue]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  useEffect(() => {
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const seq = ++reqSeqRef.current;
    debounceRef.current = window.setTimeout(async () => {
      try {
        const { data } = await api.get('/products', {
          params: { q: trimmed, limit: 6 },
        });
        if (seq !== reqSeqRef.current) return;
        setSuggestions(data?.products || []);
      } catch {
        if (seq === reqSeqRef.current) setSuggestions([]);
      } finally {
        if (seq === reqSeqRef.current) setLoading(false);
      }
    }, 260);

    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [query]);

  const executeSearch = (term: string) => {
    const clean = term.trim();
    setOpen(false);
    if (clean) {
      saveRecentSearch(clean);
      setRecentSearches(loadRecentSearches());
    }
    if (onSearchSubmit) {
      onSearchSubmit(clean);
      return;
    }
    navigate(clean ? `/search?q=${encodeURIComponent(clean)}` : '/sarees');
  };

  const handleClear = () => {
    setQuery('');
    setSuggestions([]);
    if (onSearchSubmit) onSearchSubmit('');
  };

  const popularTerms = Array.from(
    new Set([
      ...categories.slice(0, 4).map((c) => c.name),
      'Pure Silk',
      'Bridal',
      'Festive',
    ])
  ).slice(0, 6);

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          executeSearch(query);
        }}
        className="relative flex items-center"
      >
        <Search className="w-4 h-4 text-[#800E30]/75 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          aria-label="Search sarees"
          className="w-full h-10 rounded-xl bg-white border border-[#E2CEC3] pl-10 pr-10 text-[14.5px] sm:text-[14px] font-normal text-[#292020] placeholder:text-[#8C6D75] focus:outline-none focus:border-[#800E30] focus:ring-2 focus:ring-[#800E30]/12 shadow-2xs"
        />
        {loading ? (
          <Loader2 className="w-4 h-4 text-[#800E30] animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
        ) : (
          query && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-[#75645E] hover:text-[#800E30] hover:bg-[#FAEEE7]"
            >
              <X className="w-4 h-4" />
            </button>
          )
        )}
      </form>

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-xl bg-white border border-[#E5D1BA] shadow-[0_14px_34px_rgba(60,25,18,0.16)] overflow-hidden max-h-[70vh] overflow-y-auto">
          {query.trim() ? (
            loading ? (
              <div className="p-3 space-y-2">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <div className="w-11 h-13 rounded-lg aarini-skeleton shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3.5 w-3/4 rounded aarini-skeleton" />
                      <div className="h-3 w-1/3 rounded aarini-skeleton" />
                    </div>
                  </div>
                ))}
              </div>
            ) : suggestions.length === 0 ? (
              <div className="p-4 text-center space-y-1.5">
                <div className="text-[13.5px] font-medium text-[#292020]">
                  No sarees matched &ldquo;{query.trim()}&rdquo;
                </div>
                <p className="text-xs text-[#75645E]">
                  Try searching by fabric (Banarasi, Kanchipuram), color, or SKU.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#F4EAE3]">
                {suggestions.map((item) => (
                  <Link
                    key={item.id}
                    to={`/product/${item.slug}`}
                    onClick={() => {
                      saveRecentSearch(query.trim());
                      setRecentSearches(loadRecentSearches());
                      setOpen(false);
                    }}
                    className="flex items-center gap-3 px-3 py-2.5 hover:bg-[#FCF7F2] transition-colors"
                  >
                    <div className="w-11 h-14 rounded-md overflow-hidden border border-[#EBD9CF] bg-[#F4E9DF] shrink-0">
                      <SareeImage src={item.primaryImage} alt={item.name} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[13px] font-medium text-[#292020] line-clamp-1">{item.name}</div>
                      <div className="text-[11px] text-[#75645E] truncate">
                        {item.categoryName || item.fabricType} • {item.color} • SKU {item.sku}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[13px] font-bold text-[#800E30] tabular-nums">
                        {formatINR(item.sellingPrice)}
                      </div>
                      {item.discountPercent > 0 && (
                        <div className="text-[10px] font-semibold text-[#1F6E3D]">
                          {item.discountPercent}% OFF
                        </div>
                      )}
                    </div>
                  </Link>
                ))}
                <button
                  type="button"
                  onClick={() => executeSearch(query)}
                  className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-[#800E30] bg-[#FCF7F2] hover:bg-[#FAEEE7] flex items-center justify-between"
                >
                  <span>View all search results for &ldquo;{query.trim()}&rdquo;</span>
                  <Search className="w-3.5 h-3.5" />
                </button>
              </div>
            )
          ) : (
            <div className="p-3 space-y-3">
              {recentSearches.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#75645E] inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Recent Searches
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        window.localStorage.removeItem(RECENT_SEARCH_KEY);
                        setRecentSearches([]);
                      }}
                      className="text-[11px] font-medium text-[#800E30] hover:underline"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recentSearches.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => {
                          setQuery(term);
                          executeSearch(term);
                        }}
                        className="px-2.5 py-1 rounded-full bg-[#FCF7F2] border border-[#E5D1BA] text-[12px] text-[#292020] hover:border-[#800E30]"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#75645E] inline-flex items-center gap-1 mb-1.5">
                  <TrendingUp className="w-3 h-3 text-[#800E30]" /> Popular Searches
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {popularTerms.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => {
                        setQuery(term);
                        executeSearch(term);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FAEEE7] border border-[#EAD4C4] text-[12px] font-medium text-[#800E30]"
                    >
                      <Sparkles className="w-3 h-3 text-[#D4A15A]" />
                      <span>{term}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
