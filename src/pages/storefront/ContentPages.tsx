import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Headphones,
  Mail,
  MapPin,
  Phone,
  Send,
  Sparkles,
} from 'lucide-react';
import { StoreLayout } from '../../components/layout/StoreLayout';
import { LotusMark, PageBanner, SAREE_ASSETS } from '../../components/common/BrandElements';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import type { ArticleRecord } from '../../types';
import { AboutUsPage } from './AboutUsPage';

interface PageData {
  slug: string;
  title: string;
  content: string;
  updatedAt?: string;
}

export const DynamicPolicyPage: React.FC<{ slug: string; eyebrow?: string }> = ({
  slug,
  eyebrow = 'KEERTHANA HERITAGE & CARE',
}) => {
  if (slug === 'about-us') {
    return <AboutUsPage />;
  }
  const { settings } = useApp();
  const [page, setPage] = useState<PageData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get(`/content/pages/${slug}`)
      .then(({ data }) => {
        if (active && data?.success) setPage(data.page);
      })
      .catch(() => {
        if (active) setPage(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const blocks = (page?.content || '').split(/\n\n+/).filter(Boolean);

  return (
    <StoreLayout fullFooter>
      <PageBanner
        eyebrow={eyebrow}
        title={page?.title || slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
        subtitle="Crafted with transparency, authenticity, and warm customer care"
        imageUrl={SAREE_ASSETS.chanderiBlush}
      />

      <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-10">
        {loading ? (
          <div className="aarini-card p-8 space-y-4">
            <div className="h-6 w-1/3 rounded aarini-skeleton" />
            <div className="h-4 w-full rounded aarini-skeleton" />
            <div className="h-4 w-5/6 rounded aarini-skeleton" />
            <div className="h-4 w-2/3 rounded aarini-skeleton" />
          </div>
        ) : !page ? (
          <div className="aarini-card p-10 text-center space-y-3">
            <LotusMark className="w-9 h-6 mx-auto" />
            <h2 className="font-serif text-2xl font-semibold text-[#7A0E2E]">Content Coming Soon</h2>
            <p className="text-sm text-[#6B535A]">
              This policy document is being updated by the Keerthana Collections editorial team.
            </p>
            <Link to="/sarees" className="aarini-btn-primary inline-flex px-5 py-2.5 text-sm font-semibold">
              Explore Sarees
            </Link>
          </div>
        ) : (
          <div className="aarini-card p-6 sm:p-10 space-y-6">
            {slug === 'about-us' && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center pb-6 border-b border-[#EFE6DF]">
                <div className="md:col-span-5 rounded-xl overflow-hidden border border-[#E9E1DB] aspect-[4/3]">
                  <img
                    src={SAREE_ASSETS.banarasiMaroon}
                    alt="Keerthana Collections Craftsmanship"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="md:col-span-7 space-y-3">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#B68030]">
                    <Sparkles className="w-3.5 h-3.5" /> {settings.brandName}
                  </div>
                  <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#7A0E2E]">
                    {settings.storyTitle}
                  </h2>
                  <p className="text-sm text-[#5B4048] leading-relaxed">{settings.storyBody}</p>
                </div>
              </div>
            )}

            <div className="space-y-4 text-sm sm:text-[15px] text-[#3B232A] leading-relaxed">
              {blocks.map((block, idx) => {
                if (block.startsWith('Q:') || block.includes('\nA:')) {
                  const [q, ...rest] = block.split('\n');
                  return (
                    <div
                      key={idx}
                      className="rounded-xl bg-[#FDF4EF] border border-[#EFE3DC] p-4 space-y-1.5"
                    >
                      <h3 className="font-serif text-base font-semibold text-[#7A0E2E]">{q}</h3>
                      <p className="text-sm text-[#5B4048]">{rest.join(' ')}</p>
                    </div>
                  );
                }
                return <p key={idx}>{block}</p>;
              })}
            </div>

            <div className="pt-5 border-t border-[#EFE6DF] flex flex-wrap items-center justify-between gap-3 text-xs text-[#6B535A]">
              <span>
                Questions? Reach our stylist desk at{' '}
                <strong className="text-[#7A0E2E]">{settings.contactEmail}</strong> or{' '}
                <strong className="text-[#7A0E2E]">{settings.contactPhone}</strong>.
              </span>
              <Link to="/contact-us" className="text-[#7A0E2E] font-semibold hover:underline">
                Contact Customer Care →
              </Link>
            </div>
          </div>
        )}
      </div>
    </StoreLayout>
  );
};

export const ArticleDetailPage: React.FC = () => {
  const { slug } = useParams();
  const [article, setArticle] = useState<ArticleRecord | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get(`/articles/${slug}`)
      .then(({ data }) => {
        if (active && data?.success) setArticle(data.article);
      })
      .catch(() => {
        if (active) setArticle(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  return (
    <StoreLayout fullFooter>
      <PageBanner
        eyebrow={article?.category || 'KEERTHANA JOURNAL & ANNOUNCEMENTS'}
        title={article?.title || 'Boutique Story'}
        subtitle={article?.excerpt || undefined}
        imageUrl={article?.featuredImageUrl || SAREE_ASSETS.chanderiBlush}
      />
      <div className="max-w-[880px] mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {loading ? (
          <div className="aarini-card p-8 space-y-4">
            <div className="h-6 w-2/3 rounded aarini-skeleton" />
            <div className="h-4 w-full rounded aarini-skeleton" />
            <div className="h-4 w-4/5 rounded aarini-skeleton" />
          </div>
        ) : !article ? (
          <div className="aarini-card p-10 text-center space-y-3">
            <LotusMark className="w-9 h-6 mx-auto" />
            <h2 className="font-serif text-2xl font-bold text-[#800E30]">Story Not Found</h2>
            <p className="text-sm text-[#6B535A]">This announcement or article may have moved or been archived.</p>
            <Link to="/sarees" className="aarini-btn-primary inline-flex px-5 py-2.5 text-sm font-semibold">
              Explore Collections
            </Link>
          </div>
        ) : (
          <article className="aarini-card p-6 sm:p-10 space-y-6 bg-[#FFFDFB]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#75645E] pb-4 border-b border-[#EFE3DC]">
              <Link to="/" className="inline-flex items-center gap-1.5 text-[#800E30] font-semibold hover:underline">
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Home
              </Link>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#D4A15A]" />
                {new Date(article.publishedAt || article.createdAt).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </span>
            </div>
            {article.featuredImageUrl && (
              <div className="rounded-xl overflow-hidden border border-[#E5D1BA] aspect-[16/9]">
                <img src={article.featuredImageUrl} alt={article.title} className="w-full h-full object-cover" />
              </div>
            )}
            <div
              className="prose prose-sm sm:prose-base max-w-none text-[#3B232A] leading-relaxed space-y-4"
              dangerouslySetInnerHTML={{ __html: article.content }}
            />
            {article.ctaUrl && (
              <div className="pt-4 border-t border-[#EFE3DC]">
                <Link
                  to={article.ctaUrl}
                  className="aarini-btn-primary inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{article.ctaLabel || 'Explore Now'}</span>
                </Link>
              </div>
            )}
          </article>
        )}
      </div>
    </StoreLayout>
  );
};

export const ContactSupportPage: React.FC = () => {
  const { user, settings, showToast } = useApp();
  const [searchParams] = useSearchParams();
  const orderRef = searchParams.get('order') || '';
  const topicRef = searchParams.get('topic') || '';
  const defaultSubject = orderRef
    ? topicRef === 'cancel'
      ? `Cancellation Request — Order #${orderRef}`
      : `Support Inquiry — Order #${orderRef}`
    : 'Saree Styling & Sizing Inquiry';

  const [name, setName] = useState(user?.fullName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [subject, setSubject] = useState(defaultSubject);
  const [message, setMessage] = useState(
    orderRef ? `Regarding Order #${orderRef}:\n` : ''
  );
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (orderRef) {
      setSubject(defaultSubject);
    }
  }, [orderRef, defaultSubject]);

  useEffect(() => {
    if (user) {
      setName((v) => v || user.fullName);
      setEmail((v) => v || user.email);
      setPhone((v) => v || user.phone || '');
    }
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data } = await api.post('/support', { name, email, phone, subject, message });
      if (data?.success) {
        setSubmitted(true);
        setMessage('');
        showToast('Your message has been sent to Keerthana Collections Care.', 'success');
      }
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Could not send message.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <StoreLayout fullFooter>
      <PageBanner
        eyebrow="CONCIERGE & SUPPORT"
        title="Contact Keerthana Collections"
        subtitle="We are delighted to assist with bridal consultations, blouse tailoring, and order care"
        imageUrl={SAREE_ASSETS.paithaniPeacock}
      />

      <div className="max-w-[1160px] mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-7">
        {/* Left: Boutique Details */}
        <div className="lg:col-span-5 space-y-5">
          <div className="aarini-card p-6 space-y-5">
            <div>
              <h2 className="font-serif text-2xl font-semibold text-[#7A0E2E]">Boutique Concierge</h2>
              <p className="text-sm text-[#6B535A] mt-1">
                Speak directly with our saree specialists for weave guidance, custom fall & pico, or
                video showcase appointments.
              </p>
            </div>
            <div className="space-y-4 text-sm text-[#3B232A]">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#F8E7E3] text-[#7A0E2E] flex items-center justify-center shrink-0">
                  <Phone className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-semibold text-[#2D181E]">Phone & WhatsApp</div>
                  <div className="text-[#5B4048]">{settings.contactPhone}</div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#F8E7E3] text-[#7A0E2E] flex items-center justify-center shrink-0">
                  <Mail className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-semibold text-[#2D181E]">Email Desk</div>
                  <div className="text-[#5B4048]">{settings.contactEmail}</div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#F8E7E3] text-[#7A0E2E] flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-semibold text-[#2D181E]">Flagship Studio</div>
                  <div className="text-[#5B4048]">{settings.contactAddress}</div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#F8E7E3] text-[#7A0E2E] flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-semibold text-[#2D181E]">Working Hours</div>
                  <div className="text-[#5B4048]">{settings.supportHours}</div>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-gradient-to-br from-[#7A0E2E] to-[#590A21] text-white p-6 space-y-2">
            <div className="inline-flex items-center gap-2 text-[#F6E1B7] text-xs font-semibold uppercase tracking-wider">
              <Headphones className="w-4 h-4" /> Bridal Trousseau Assistance
            </div>
            <p className="font-serif text-xl font-semibold">Planning a Wedding Wardrobe?</p>
            <p className="text-xs text-[#F8E7E3]/90 leading-relaxed">
              Send us your ceremony palette and budget — our master weavers curate bespoke Banarasi,
              Kanchipuram, and Paithani drapes with matching silk blouses.
            </p>
          </div>
        </div>

        {/* Right: Support Ticket Form */}
        <div className="lg:col-span-7">
          <div className="aarini-card p-6 sm:p-8">
            <h2 className="font-serif text-2xl font-semibold text-[#7A0E2E]">Send Us a Message</h2>
            <p className="text-xs text-[#6B535A] mt-1">
              Every inquiry is logged in our boutique system and visible in the Keerthana Collections Admin desk.
            </p>

            {submitted && (
              <div className="mt-4 rounded-xl bg-[#DDF1E2] border border-[#C3E5CC] px-4 py-3 text-sm text-[#1F6E3D] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                Thank you! Your message has been received. Our concierge will respond shortly.
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#5B4048] mb-1">Full Name</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ananya Sharma"
                    className="aarini-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B4048] mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="aarini-input"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#5B4048] mb-1">Phone Number</label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="aarini-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B4048] mb-1">Subject</label>
                  <select
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="aarini-input"
                  >
                    <option>Saree Styling & Sizing Inquiry</option>
                    <option>Order Status & Delivery</option>
                    <option>Custom Blouse Stitching</option>
                    <option>Return or Exchange Request</option>
                    <option>Bridal Trousseau Consultation</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5B4048] mb-1">Message</label>
                <textarea
                  required
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share your saree SKU, order number, or styling preference..."
                  className="aarini-input"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="aarini-btn-primary px-6 py-2.5 text-sm font-semibold inline-flex items-center gap-2"
              >
                <Send className="w-4 h-4" /> {submitting ? 'Sending...' : 'Submit Inquiry'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </StoreLayout>
  );
};

export const NotFoundPage: React.FC = () => (
  <StoreLayout>
    <div className="max-w-lg mx-auto px-4 py-20 text-center space-y-4">
      <LotusMark className="w-12 h-8 mx-auto" />
      <div className="text-xs font-semibold tracking-[0.2em] uppercase text-[#B68030]">404 — Page Not Found</div>
      <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#7A0E2E]">
        This Drape Could Not Be Found
      </h1>
      <p className="text-sm text-[#6B535A]">
        The page you are looking for may have moved or is no longer available. Explore our latest
        handwoven collections below.
      </p>
      <div className="flex items-center justify-center gap-3 pt-2">
        <Link to="/" className="aarini-btn-primary px-6 py-2.5 text-sm font-semibold">
          Return Home
        </Link>
        <Link to="/sarees" className="aarini-btn-outline px-6 py-2.5 text-sm font-semibold">
          Browse Sarees
        </Link>
      </div>
    </div>
  </StoreLayout>
);
