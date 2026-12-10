import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  Clock,
  Loader2,
  Search,
  User,
} from 'lucide-react';
import { LIVE_APP_URL } from '../firebase';
import { useStories } from '../hooks/useStories';
import { applyPageSeo, resetDefaultSeo } from '../utils/seoMeta';
import { KasaQrLogo } from './KasaQrLogo';

interface StoriesIndexViewProps {
  onGoHome: () => void;
  onOpenStory: (slug: string) => void;
}

function formatStoryDate(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export const StoriesIndexView: React.FC<StoriesIndexViewProps> = ({
  onGoHome,
  onOpenStory,
}) => {
  const { stories, loading } = useStories({ includeDrafts: false });
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    applyPageSeo({
      title: 'Stories & Restaurant QR Ordering Guides | KasaQR',
      description:
        'Explore KasaQR Stories: practical guides on commission-free QR menu ordering, Kitchen Display Systems (KDS), cafe growth playbooks, and Indian restaurant success stories.',
      canonicalUrl: `${LIVE_APP_URL}/stories`,
      keywords: [
        'KasaQR stories',
        'QR menu ordering blog',
        'restaurant ordering guides India',
        'cafe growth tips',
        'commission-free QR menu',
      ],
      ogType: 'website',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'Blog',
        name: 'KasaQR Stories',
        url: `${LIVE_APP_URL}/stories`,
        description:
          'Playbooks, guides, and stories for Indian cafes, restaurants, and street counters using commission-free QR menu ordering.',
        publisher: {
          '@type': 'Organization',
          name: 'KasaQR',
          url: LIVE_APP_URL,
        },
      },
    });
    return () => resetDefaultSeo();
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>();
    stories.forEach((s) => set.add(s.category));
    return ['All', ...Array.from(set)];
  }, [stories]);

  const filteredStories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return stories.filter((s) => {
      const matchCat = selectedCategory === 'All' || s.category === selectedCategory;
      const matchQ =
        !q ||
        s.title.toLowerCase().includes(q) ||
        s.excerpt.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        (s.seoKeywords ?? []).some((k) => k.toLowerCase().includes(q));
      return matchCat && matchQ;
    });
  }, [stories, selectedCategory, searchQuery]);

  const featuredStory =
    selectedCategory === 'All' && !searchQuery.trim() && filteredStories.length > 0
      ? filteredStories[0]
      : null;
  const gridStories = featuredStory ? filteredStories.slice(1) : filteredStories;

  return (
    <div className="min-h-screen bg-[#FAF9F7] text-[#141413] flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-[#FAF9F7]/92 backdrop-blur-md border-b border-[#E5E5E0]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex items-center gap-2 cursor-pointer"
            aria-label="Back to KasaQR Home"
          >
            <KasaQrLogo size="md" />
          </button>

          <div className="flex items-center gap-3 sm:gap-5">
            <button
              type="button"
              onClick={onGoHome}
              className="text-xs sm:text-sm font-medium text-[#575752] hover:text-[#141413] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Home
            </button>
            <span className="text-xs sm:text-sm font-semibold text-[#166534] border-b-2 border-[#166534] pb-0.5">
              Stories
            </span>
            <button
              type="button"
              onClick={() => {
                onGoHome();
                window.setTimeout(() => {
                  document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
                }, 120);
              }}
              className="hidden sm:inline-flex min-h-[38px] px-4 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs font-semibold items-center gap-1.5 transition-colors cursor-pointer"
            >
              Start Free Setup
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8 sm:space-y-10">
        {/* Editorial Masthead */}
        <section className="max-w-3xl space-y-3">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#EA580C]">
            <BookOpen className="w-3.5 h-3.5" />
            <span>KasaQR Stories · kasaqr.in/stories</span>
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-semibold text-[#141413] leading-[1.1] tracking-tight">
            Playbooks &amp; Stories for Modern Indian Cafes and Restaurants
          </h1>
          <p className="text-sm sm:text-base text-[#575752] leading-relaxed">
            Practical guides on commission-free Quick Response (QR) menu ordering, live Kitchen
            Display Systems (KDS), menu engineering, and growing direct dine-in profits.
          </p>
        </section>

        {/* Search & Category Filter */}
        <section className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-2 border-b border-[#E5E5E0]">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 md:pb-0">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-[#141413] text-white'
                    : 'bg-white border border-[#E5E5E0] text-[#575752] hover:text-[#141413]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-[#6B6B65] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search stories..."
              aria-label="Search stories"
              className="w-full min-h-[40px] pl-10 pr-4 rounded-xl border border-[#E5E5E0] bg-white text-xs sm:text-sm text-[#141413] focus:border-[#166534] focus:outline-none"
            />
          </div>
        </section>

        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3 text-[#6B6B65]">
            <Loader2 className="w-7 h-7 animate-spin text-[#166534]" />
            <p className="text-sm font-medium">Loading KasaQR Stories...</p>
          </div>
        ) : filteredStories.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E5E5E0] p-10 sm:p-14 text-center space-y-3">
            <BookOpen className="w-9 h-9 text-[#9A9A92] mx-auto" />
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#141413]">
              {stories.length === 0
                ? 'Fresh KasaQR Stories Are Coming Soon'
                : 'No stories matched your search'}
            </h2>
            <p className="text-sm text-[#575752] max-w-md mx-auto">
              {stories.length === 0
                ? 'Our team is publishing new guides on zero-commission QR table ordering and kitchen workflows. Check back shortly!'
                : 'Try clearing your search term or switching back to All categories.'}
            </p>
            <div className="pt-2">
              {stories.length === 0 ? (
                <button
                  type="button"
                  onClick={onGoHome}
                  className="min-h-[42px] px-5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  Explore KasaQR Homepage
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('All');
                    setSearchQuery('');
                  }}
                  className="min-h-[40px] px-4 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-xs font-semibold text-[#141413] cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-8 sm:space-y-10">
            {/* Featured Lead Story */}
            {featuredStory && (
              <article
                onClick={() => onOpenStory(featuredStory.slug)}
                className="group cursor-pointer bg-white rounded-3xl border border-[#E5E5E0] overflow-hidden grid grid-cols-1 lg:grid-cols-12 hover:border-[#166534]/50 transition-all shadow-xs"
              >
                <div className="lg:col-span-6 aspect-[16/10] lg:aspect-auto bg-[#141413] overflow-hidden">
                  {featuredStory.coverImage &&
                  !featuredStory.coverImage.startsWith('storyMedia:') ? (
                    <img
                      src={featuredStory.coverImage}
                      alt={featuredStory.title}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
                    />
                  ) : (
                    <div className="w-full h-full min-h-[240px] bg-gradient-to-br from-[#062216] via-[#0F4429] to-[#166534] flex items-center justify-center p-8 text-white font-display text-2xl font-semibold text-center">
                      {featuredStory.title}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between gap-5">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-2.5 py-1 rounded-lg bg-[#FFF7ED] text-[#C2410C] font-bold">
                        {featuredStory.category}
                      </span>
                      <span className="text-[#6B6B65] inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {featuredStory.readTimeMinutes} min read
                      </span>
                      <span className="text-[#6B6B65] inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {formatStoryDate(featuredStory.publishedAt || featuredStory.createdAt)}
                      </span>
                    </div>

                    <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#141413] leading-snug group-hover:text-[#166534] transition-colors">
                      {featuredStory.title}
                    </h2>

                    <p className="text-sm sm:text-base text-[#575752] leading-relaxed line-clamp-3">
                      {featuredStory.excerpt}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-4 border-t border-[#F0F0EC]">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#575752]">
                      <User className="w-3.5 h-3.5 text-[#8E8E87]" />
                      {featuredStory.authorName}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#166534] group-hover:translate-x-0.5 transition-transform">
                      Read Full Story
                      <ArrowRight className="w-4 h-4" />
                    </span>
                  </div>
                </div>
              </article>
            )}

            {/* Story Cards Grid */}
            {gridStories.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {gridStories.map((story) => (
                  <article
                    key={story.id}
                    onClick={() => onOpenStory(story.slug)}
                    className="group cursor-pointer bg-white rounded-2xl border border-[#E5E5E0] overflow-hidden flex flex-col justify-between hover:border-[#166534]/50 transition-all"
                  >
                    <div>
                      <div className="aspect-[16/10] bg-[#141413] overflow-hidden">
                        {story.coverImage && !story.coverImage.startsWith('storyMedia:') ? (
                          <img
                            src={story.coverImage}
                            alt={story.title}
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-[#2A1107] to-[#C2410C] flex items-center justify-center p-5 text-white font-display text-lg font-semibold text-center">
                            {story.title}
                          </div>
                        )}
                      </div>

                      <div className="p-5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-[#C2410C]">{story.category}</span>
                          <span className="text-[#6B6B65]">{story.readTimeMinutes} min read</span>
                        </div>
                        <h3 className="font-display text-lg font-semibold text-[#141413] leading-snug group-hover:text-[#166534] transition-colors line-clamp-2">
                          {story.title}
                        </h3>
                        <p className="text-xs sm:text-sm text-[#575752] leading-relaxed line-clamp-3">
                          {story.excerpt}
                        </p>
                      </div>
                    </div>

                    <div className="px-5 py-3.5 border-t border-[#F0F0EC] flex items-center justify-between text-xs">
                      <span className="text-[#6B6B65]">
                        {formatStoryDate(story.publishedAt || story.createdAt)}
                      </span>
                      <span className="font-semibold text-[#166534] inline-flex items-center gap-1">
                        Read
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-[#E5E5E0] bg-white mt-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#6B6B65]">
          <div className="flex items-center gap-3">
            <KasaQrLogo size="sm" />
            <span>· Commission-free QR Menu Ordering for Indian Restaurants &amp; Cafes</span>
          </div>
          <p>
            Design and maintained by{' '}
            <a
              href="https://mahishika.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#141413] underline underline-offset-2 hover:text-[#166534]"
            >
              @mahishika.digital
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
};
