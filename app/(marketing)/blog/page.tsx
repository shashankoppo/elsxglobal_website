'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Calendar, Clock } from 'lucide-react';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import { listBlogCategories, listBlogPosts, type BlogCategory } from '@/lib/content/blog-posts';

export default function BlogPage() {
  const posts = useMemo(() => listBlogPosts(), []);
  const categories = useMemo(() => ['All', ...listBlogCategories()] as const, []);
  const [active, setActive] = useState<(typeof categories)[number]>('All');
  const filtered =
    active === 'All' ? posts : posts.filter((p) => p.category === (active as BlogCategory));
  const featured = posts[0];

  return (
    <main className="v4-page bg-ink text-text-primary-v4">
      <PageHeroV4
        title="Insights"
        description="Architecture, INR+GST hosting, partner economics, and ISO 27001-aligned operations—written from the control plane we actually run."
        eyebrow="ELSxGlobal Blog"
      />

      <ScrollReveal>
        <section className="v4-section pt-4 pb-8">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            {featured && (
              <Link
                href={`/blog/${featured.slug}`}
                className="block rounded-2xl border border-hairline bg-ink-surface p-8 md:p-12 hover:border-signal/40 transition-colors"
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-signal mb-3">
                  Featured · {featured.category}
                </p>
                <h2 className="v4-display text-3xl md:text-4xl text-text-primary-v4 mb-4 max-w-3xl">
                  {featured.title}
                </h2>
                <p className="text-text-secondary-v4 text-lg max-w-2xl mb-6">{featured.description}</p>
                <span className="inline-flex items-center gap-2 text-signal text-sm font-semibold">
                  Read article <ArrowRight className="w-4 h-4" />
                </span>
              </Link>
            )}

            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActive(cat)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium border ${
                    active === cat
                      ? 'border-signal bg-signal/15 text-signal'
                      : 'border-hairline text-text-muted-v4 hover:text-text-primary-v4'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filtered.map((post) => (
                <Link
                  key={post.slug}
                  href={`/blog/${post.slug}`}
                  className="rounded-xl border border-hairline bg-ink-surface/60 p-5 hover:border-signal/30 transition-colors flex flex-col"
                >
                  <p className="text-[11px] uppercase tracking-wider text-signal mb-2">{post.category}</p>
                  <h3 className="text-lg font-semibold text-text-primary-v4 mb-2 leading-snug">{post.title}</h3>
                  <p className="text-sm text-text-secondary-v4 line-clamp-3 flex-1">{post.description}</p>
                  <div className="mt-4 flex items-center gap-3 text-xs text-text-muted-v4">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      {new Date(post.publishedAt).toLocaleDateString('en-IN', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {post.readingMinutes} min
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      </ScrollReveal>
    </main>
  );
}
