import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Camera,
  CheckCircle2,
  Edit3,
  MessageSquarePlus,
  RotateCcw,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { formatTemplate } from '../../i18n/translations';
import type { ProductRatingSummary, ProductReview } from '../../types';

function getInitials(name: string): string {
  return String(name || 'A')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export const ProductReviewsSection: React.FC<{
  productId: number;
  productSlug: string;
  initialSummary?: ProductRatingSummary;
  onReviewStatsUpdated?: (summary: ProductRatingSummary) => void;
}> = ({ productId, productSlug, initialSummary, onReviewStatsUpdated }) => {
  const { user, showToast, setMobileSheetOpen, t } = useApp();

  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [summary, setSummary] = useState<ProductRatingSummary>(
    initialSummary || {
      averageRating: 0,
      totalApproved: 0,
      distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
    }
  );
  const [myUsage, setMyUsage] = useState<{
    count: number;
    limit: number;
    remaining: number;
    myReviews: ProductReview[];
  } | null>(null);

  const [sort, setSort] = useState<'recent' | 'highest' | 'lowest'>('recent');
  const [ratingFilter, setRatingFilter] = useState<number>(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [deletingReviewId, setDeletingReviewId] = useState<number | null>(null);
  const onStatsUpdatedRef = useRef(onReviewStatsUpdated);
  onStatsUpdatedRef.current = onReviewStatsUpdated;

  // Create / Edit Review form state
  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revComment, setRevComment] = useState('');
  const [revImages, setRevImages] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);
  const [editingReviewId, setEditingReviewId] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // Mobile modal sheets
  const [mobileAllReviewsOpen, setMobileAllReviewsOpen] = useState(false);
  const [mobileWriteOpen, setMobileWriteOpen] = useState(false);

  useEffect(() => {
    const anyOpen = mobileAllReviewsOpen || mobileWriteOpen;
    setMobileSheetOpen(anyOpen);
    document.body.style.overflow = anyOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
      setMobileSheetOpen(false);
    };
  }, [mobileAllReviewsOpen, mobileWriteOpen, setMobileSheetOpen]);

  const fetchReviews = useCallback(
    async (targetPage: number, append: boolean) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setFetchError(null);
      try {
        const { data } = await api.get(`/products/${productSlug}/reviews`, {
          params: {
            sort,
            rating: ratingFilter > 0 ? ratingFilter : undefined,
            page: targetPage,
            limit: 3,
          },
        });
        if (data?.success) {
          const fetched = (data.reviews || []) as ProductReview[];
          setReviews((prev) => {
            if (!append) return fetched;
            const seen = new Set(prev.map((r) => r.id));
            return [...prev, ...fetched.filter((r) => !seen.has(r.id))];
          });
          if (data.ratingSummary) {
            setSummary(data.ratingSummary);
            onStatsUpdatedRef.current?.(data.ratingSummary);
          }
          setMyUsage(data.myReviewUsage || null);
          setPage(targetPage);
          setTotalPages(data.pagination?.totalPages || 1);
        } else {
          setFetchError(data?.error || 'Could not load reviews.');
        }
      } catch {
        if (!append) setReviews([]);
        setFetchError('Unable to load reviews right now. Please retry.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [productSlug, sort, ratingFilter]
  );

  const handleDeleteReview = async (reviewId: number) => {
    if (deletingReviewId !== null) return;
    setDeletingReviewId(reviewId);
    try {
      const { data } = await api.delete(`/products/${productId}/reviews/${reviewId}`);
      if (data?.success) {
        showToast('Your review was deleted.', 'success');
        if (editingReviewId === reviewId) {
          setEditingReviewId(null);
          setRevTitle('');
          setRevComment('');
          setRevRating(5);
        }
        await fetchReviews(1, false);
      }
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Could not delete review.', 'error');
    } finally {
      setDeletingReviewId(null);
    }
  };

  useEffect(() => {
    void fetchReviews(1, false);
  }, [fetchReviews, user?.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError('');
    if (revComment.trim().length < 5) {
      setFormError('Please write at least 5 characters describing your saree experience.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingReviewId) {
        const { data } = await api.put(`/products/${productId}/reviews/${editingReviewId}`, {
          rating: revRating,
          title: revTitle.trim(),
          comment: revComment.trim(),
          imageUrls: revImages,
        });
        showToast(data?.message || 'Review updated and queued for approval.', 'success');
      } else {
        const { data } = await api.post(`/products/${productId}/reviews`, {
          rating: revRating,
          title: revTitle.trim(),
          comment: revComment.trim(),
          imageUrls: revImages,
        });
        showToast(
          data?.message || 'Review submitted. It will appear after admin approval.',
          'success'
        );
      }
      setEditingReviewId(null);
      setRevTitle('');
      setRevComment('');
      setRevImages([]);
      setRevRating(5);
      setMobileWriteOpen(false);
      await fetchReviews(1, false);
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'Could not submit review.';
      setFormError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (revImages.length >= 3) {
      showToast('Up to 3 photos allowed per review.', 'info');
      return;
    }
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const { data } = await api.post(`/products/${productId}/reviews/upload`, fd);
      if (data?.success && data.imageUrl) {
        setRevImages((prev) => [...prev.slice(0, 2), data.imageUrl]);
      }
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Could not upload photo.', 'error');
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const startEditReview = (r: ProductReview) => {
    setEditingReviewId(r.id);
    setRevRating(r.rating);
    setRevTitle(r.title || '');
    setRevComment(r.comment);
    setRevImages(Array.isArray(r.imageUrls) ? r.imageUrls : []);
    setFormError('');
    setMobileWriteOpen(true);
  };

  const usedCount = myUsage?.count ?? 0;
  const limitReached = usedCount >= 3 && !editingReviewId;

  const renderReviewCard = (r: ProductReview) => (
    <article
      key={r.id}
      data-product-review-card={r.id}
      className="rounded-xl bg-[#FFFBF6] border border-[#E5D1BA]/85 p-3.5 sm:p-4 space-y-2"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-full bg-[#FAEEE7] border border-[#E5C9BE] text-[#800E30] text-xs font-bold flex items-center justify-center shrink-0">
            {getInitials(r.authorName)}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-xs sm:text-[13px] text-[#2D181E] truncate">
                {r.authorName}
              </span>
              {r.isVerifiedPurchase && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#EEF9F1] border border-[#B6DFC2] text-[10px] font-semibold text-[#1F6E3D]">
                  <ShieldCheck className="w-3 h-3" /> {t.reviews.verifiedPurchase}
                </span>
              )}
            </div>
            <div className="text-[10.5px] text-[#8C6D75]">
              {new Date(r.createdAt).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
              {r.isEdited ? ' • Edited' : ''}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-0.5 text-[#D4A15A] shrink-0" aria-label={`${r.rating} out of 5 stars`}>
          {Array.from({ length: 5 }).map((_, i) => (
            <Star
              key={i}
              className={`w-3.5 h-3.5 ${i < r.rating ? 'fill-current text-[#D4A15A]' : 'text-[#E5D8D1]'}`}
            />
          ))}
        </div>
      </div>

      {r.title && <h5 className="text-xs sm:text-[13px] font-bold text-[#800E30] leading-snug">{r.title}</h5>}
      <p className="text-xs text-[#4B3138] leading-relaxed break-words">{r.comment}</p>
      {Array.isArray(r.imageUrls) && r.imageUrls.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {r.imageUrls.map((url, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setLightboxImg(url)}
              aria-label={`View review photo ${idx + 1}`}
              className="w-16 h-16 rounded-lg overflow-hidden border border-[#E5D1BA] bg-white shrink-0 hover:border-[#800E30]"
            >
              <img src={url} alt={`Customer photo ${idx + 1}`} className="w-full h-full object-cover" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </article>
  );

  const renderWriteFormContent = () => (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[#EFE6DF]">
        <div>
          <h4 className="text-[16px] font-semibold text-[#292020]">
            {editingReviewId ? t.reviews.editReview : t.reviews.writeReview}
          </h4>
          {user && (
            <div
              data-review-quota-indicator="true"
              className={`text-[11px] font-semibold mt-0.5 ${
                limitReached ? 'text-[#B3263A]' : 'text-[#75645E]'
              }`}
            >
              {usedCount >= 3
                ? `Review limit reached — ${usedCount} of 3`
                : `${usedCount} of 3 reviews submitted`}
            </div>
          )}
        </div>
        {editingReviewId && (
          <button
            type="button"
            onClick={() => {
              setEditingReviewId(null);
              setRevTitle('');
              setRevComment('');
              setRevImages([]);
              setRevRating(5);
            }}
            className="text-[11px] font-semibold text-[#800E30] hover:underline"
          >
            {t.reviews.cancelEdit}
          </button>
        )}
      </div>

      {!user ? (
        <div className="rounded-xl bg-[#FDF4EF] border border-[#E5D1BA] p-4 space-y-2.5 text-xs text-[#5B4048]">
          <p className="leading-relaxed">
            {t.reviews.signInPrompt}
          </p>
          <Link
            to={`/login?redirect=/product/${productSlug}`}
            className="aarini-btn-primary inline-flex px-4 py-2 text-xs font-semibold"
          >
            {t.reviews.signInToReview}
          </Link>
        </div>
      ) : limitReached ? (
        <div
          data-review-limit-reached="true"
          className="rounded-xl bg-[#FAEEE7] border border-[#E5C9BE] p-4 space-y-1.5 text-xs text-[#800E30]"
        >
          <div className="font-bold flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{t.reviews.limitReachedTitle}</span>
          </div>
          <p className="text-[#5B4048] leading-relaxed">
            {t.reviews.limitReachedDesc}
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div>
            <span className="block font-semibold text-[#5B4048] mb-1">{t.reviews.yourRating}</span>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={`Rate ${n} stars`}
                  onClick={() => setRevRating(n)}
                  className="p-1 rounded-md hover:bg-[#FAEEE7] transition-colors"
                >
                  <Star
                    className={`w-6 h-6 ${n <= revRating ? 'fill-current text-[#D4A15A]' : 'text-[#DFD2CA]'}`}
                  />
                </button>
              ))}
              <span className="ml-1 text-[11px] font-semibold text-[#800E30]">{revRating}/5</span>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#5B4048] mb-1">{t.reviews.headlineOptional}</label>
            <input
              maxLength={150}
              value={revTitle}
              onChange={(e) => setRevTitle(e.target.value)}
              placeholder={t.reviews.headlinePlaceholder}
              className="aarini-input text-[16px] sm:text-xs"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#5B4048] mb-1">{t.reviews.descriptionRequired}</label>
            <textarea
              required
              minLength={5}
              maxLength={3000}
              rows={3}
              value={revComment}
              onChange={(e) => setRevComment(e.target.value)}
              placeholder={t.reviews.descriptionPlaceholder}
              className="aarini-input text-[16px] sm:text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block font-semibold text-[#5B4048]">{t.reviews.addPhotosOptional}</span>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handlePhotoSelect}
            />
            <div className="flex flex-wrap items-center gap-2">
              {revImages.map((url, idx) => (
                <div key={idx} className="relative w-14 h-14 rounded-lg overflow-hidden border border-[#E5D1BA]">
                  <img src={url} alt="" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setRevImages((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove photo"
                    className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/65 text-white flex items-center justify-center"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              ))}
              {revImages.length < 3 && (
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => photoInputRef.current?.click()}
                  className="h-14 px-3 rounded-lg border border-dashed border-[#CBB6AD] bg-[#FCF7F2] text-[#800E30] font-semibold inline-flex items-center gap-1.5 hover:bg-[#FAEEE7]"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{uploadingPhoto ? t.reviews.uploadingPhoto : t.reviews.uploadPhoto}</span>
                </button>
              )}
            </div>
          </div>

          {formError && (
            <div role="alert" className="rounded-lg bg-[#FCE7EA] border border-[#E5AEB6] px-3 py-2 text-[11px] font-medium text-[#800E30]">
              {formError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="aarini-btn-primary w-full py-2.5 text-xs font-semibold disabled:opacity-50"
          >
            {submitting ? t.reviews.submitting : editingReviewId ? t.reviews.updateReview : t.reviews.submitReview}
          </button>
        </form>
      )}

      {/* Customer's own submissions for this saree (visible across pending / approved / rejected with Edit option) */}
      {user && myUsage && myUsage.myReviews.length > 0 && (
        <div className="pt-3 border-t border-[#EFE6DF] space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#9E6B24]">
            Your Submissions ({myUsage.count}/3)
          </div>
          <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
            {myUsage.myReviews.map((mr) => (
              <div key={mr.id} className="rounded-lg bg-[#FCF7F2] border border-[#E5D1BA] p-2.5 text-[11px] space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize ${
                      mr.moderationStatus === 'approved'
                        ? 'bg-[#EEF9F1] text-[#1F6E3D]'
                        : mr.moderationStatus === 'rejected'
                        ? 'bg-[#FCE7EA] text-[#800E30]'
                        : 'bg-[#FFF5E8] text-[#8A5A17]'
                    }`}
                  >
                    {mr.moderationStatus || (mr.isApproved ? 'approved' : 'pending')}
                  </span>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => startEditReview(mr)}
                      className="text-[#800E30] font-semibold hover:underline inline-flex items-center gap-0.5"
                    >
                      <Edit3 className="w-3 h-3" /> Edit
                    </button>
                    <button
                      type="button"
                      disabled={deletingReviewId === mr.id}
                      onClick={() => void handleDeleteReview(mr.id)}
                      className="text-[#B3263A] font-semibold hover:underline inline-flex items-center gap-0.5 disabled:opacity-50"
                    >
                      <Trash2 className="w-3 h-3" /> Delete
                    </button>
                  </div>
                </div>
                {mr.title && <div className="font-semibold text-[#2D181E] truncate">{mr.title}</div>}
                <p className="text-[#5B4048] line-clamp-2">{mr.comment}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Desktop Two-Column Layout (items-start prevents vertical form stretching) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Summary + Distribution + Controls + Scrollable List */}
        <div className="lg:col-span-7 space-y-4">
          {/* Summary + 5-Star Distribution */}
          <div className="rounded-2xl bg-[#FCF7F2] border border-[#E5D1BA] p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-4 text-center sm:border-r sm:border-[#E5D1BA] sm:pr-4 space-y-1">
              <div className="text-3xl font-bold text-[#800E30] tabular-nums">
                {summary.averageRating > 0 ? summary.averageRating.toFixed(1) : '—'}
              </div>
              <div className="flex items-center justify-center gap-0.5 text-[#D4A15A]">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className={`w-4 h-4 ${
                      i < Math.round(summary.averageRating) ? 'fill-current text-[#D4A15A]' : 'text-[#E3D5CC]'
                    }`}
                  />
                ))}
              </div>
              <div className="text-xs text-[#6B535A] font-medium">
                {formatTemplate(t.reviews.approvedCount, { count: summary.totalApproved })}
              </div>
            </div>

            <div className="sm:col-span-8 space-y-1.5">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = summary.distribution?.[star] || 0;
                const pct = summary.totalApproved > 0 ? Math.round((count / summary.totalApproved) * 100) : 0;
                const active = ratingFilter === star;
                return (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRatingFilter((cur) => (cur === star ? 0 : star))}
                    className={`w-full flex items-center gap-2 text-xs rounded-md px-1.5 py-0.5 transition-colors ${
                      active ? 'bg-[#FAEEE7] font-bold text-[#800E30]' : 'text-[#5B4048] hover:bg-[#FAEEE7]/50'
                    }`}
                  >
                    <span className="w-8 text-left tabular-nums">{star} ★</span>
                    <div className="flex-1 h-2 rounded-full bg-[#EFE0D7] overflow-hidden">
                      <div
                        className="h-full bg-[#D4A15A] rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-7 text-right text-[11px] tabular-nums text-[#75645E]">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sort & Filter Controls Outside Scrollable Area */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setRatingFilter(0)}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                  ratingFilter === 0
                    ? 'bg-[#800E30] text-white'
                    : 'bg-[#FFFBF6] text-[#4B3138] border border-[#E5D1BA] hover:bg-[#FAEEE7]'
                }`}
              >
                {t.reviews.all} ({summary.totalApproved})
              </button>
              {ratingFilter > 0 && (
                <span className="text-xs text-[#800E30] font-semibold">
                  Showing {ratingFilter}-star reviews
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <select
                aria-label="Sort reviews"
                value={sort}
                onChange={(e) => setSort(e.target.value as any)}
                className="aarini-input py-1.5 px-3 text-xs w-auto bg-[#FFFBF6]"
              >
                <option value="recent">{t.reviews.mostRecent}</option>
                <option value="highest">{t.reviews.highestRating}</option>
                <option value="lowest">{t.reviews.lowestRating}</option>
              </select>
            </div>
          </div>

          {/* Scrollable Review List (max-h-[480px] with subtle scrollbar, no horizontal scroll) */}
          {loading ? (
            <div className="space-y-3">
              <div className="h-24 rounded-xl aarini-skeleton" />
              <div className="h-24 rounded-xl aarini-skeleton" />
            </div>
          ) : fetchError ? (
            <div className="rounded-xl bg-[#FFFDFB] border border-[#EAE0D8] p-5 text-center space-y-2.5 text-[13px] text-[#5B4048]">
              <p>{fetchError}</p>
              <button
                type="button"
                onClick={() => void fetchReviews(1, false)}
                className="h-9 px-4 rounded-lg border border-[#800E30] text-[#800E30] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Retry
              </button>
            </div>
          ) : reviews.length === 0 ? (
            <div className="rounded-xl bg-[#FCF7F2] border border-[#EAE0D8] p-5 text-center space-y-2 text-[13px] text-[#6B535A]">
              <p>
                {ratingFilter > 0
                  ? formatTemplate(t.reviews.emptyStarFilter, { star: ratingFilter })
                  : t.reviews.emptyState}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div
                data-reviews-scroll-list="true"
                className="max-h-[480px] overflow-y-auto overflow-x-hidden pr-1.5 space-y-2.5 [scrollbar-width:thin] [scrollbar-color:#C9A8AE_#FAF3EE]"
              >
                {reviews.map(renderReviewCard)}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {page < totalPages && (
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={() => void fetchReviews(page + 1, true)}
                    className="aarini-btn-outline px-4 py-2 text-xs font-semibold"
                  >
                    {loadingMore ? t.common.loading : t.reviews.loadMoreReviews}
                  </button>
                )}

                {summary.totalApproved > 3 && (
                  <button
                    type="button"
                    onClick={() => setMobileAllReviewsOpen(true)}
                    className="lg:hidden text-xs font-semibold text-[#800E30] underline ml-auto"
                  >
                    {t.reviews.viewAllReviews}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Mobile Prominent Write Review CTA */}
          <div className="lg:hidden pt-1">
            <button
              type="button"
              onClick={() => setMobileWriteOpen(true)}
              className="aarini-btn-primary w-full py-3 text-xs font-semibold inline-flex items-center justify-center gap-2"
            >
              <MessageSquarePlus className="w-4 h-4" />
              <span>{limitReached ? `${t.reviews.yourSubmissions} (3/3)` : t.reviews.writeReview}</span>
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN (Desktop): Compact Self-Sizing Form (align-items: start) */}
        <aside className="hidden lg:block lg:col-span-5 rounded-2xl bg-white border border-[#E5D1BA] p-5 shadow-2xs">
          {renderWriteFormContent()}
        </aside>
      </div>

      {/* Mobile Full Reviews Sheet */}
      <AnimatePresence>
        {mobileAllReviewsOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end">
            <motion.button
              type="button"
              aria-label="Close reviews sheet"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileAllReviewsOpen(false)}
              className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.2 }}
              className="relative bg-[#FFFDFB] rounded-t-[24px] max-h-[85dvh] flex flex-col overflow-hidden border-t border-[#E5D1BA]"
            >
              <div className="px-4 py-3.5 border-b border-[#EFE6DF] flex items-center justify-between">
                <h3 className="text-[16px] font-semibold text-[#292020]">
                  Customer Reviews ({summary.totalApproved})
                </h3>
                <button
                  type="button"
                  onClick={() => setMobileAllReviewsOpen(false)}
                  className="p-1.5 rounded-full bg-[#FAEEE7] text-[#800E30]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 overflow-y-auto space-y-2.5 pb-10">
                {reviews.map(renderReviewCard)}
                {page < totalPages && (
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={() => void fetchReviews(page + 1, true)}
                    className="aarini-btn-outline w-full py-2.5 text-xs font-semibold"
                  >
                    {loadingMore ? 'Loading…' : 'Load More'}
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Mobile Write / Edit Review Bottom Sheet */}
      <AnimatePresence>
        {mobileWriteOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end">
            <motion.button
              type="button"
              aria-label="Close write review sheet"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileWriteOpen(false)}
              className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.2 }}
              className="relative bg-[#FFFDFB] rounded-t-[24px] max-h-[88dvh] overflow-y-auto p-5 pb-10 border-t border-[#E5D1BA]"
            >
              <div className="flex justify-end mb-1">
                <button
                  type="button"
                  onClick={() => setMobileWriteOpen(false)}
                  className="p-1.5 rounded-full bg-[#FAEEE7] text-[#800E30]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {renderWriteFormContent()}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* Full-Screen Review Photo Lightbox */}
      {lightboxImg && (
        <div
          className="fixed inset-0 z-[70] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxImg(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxImg(null)}
            aria-label={t.common.close}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxImg}
            alt="Customer review"
            className="max-w-full max-h-[85vh] object-contain rounded-lg"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};
