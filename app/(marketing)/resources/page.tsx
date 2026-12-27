import Link from 'next/link';
import { ArrowRight, Mail } from 'lucide-react';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { listBlogPosts } from '@/lib/content/blog-posts';
import { CONTACT } from '@/lib/contact';

export default function ResourcesPage() {
  const posts = listBlogPosts();

  return (
    <main className="v4-page bg-ink text-text-primary-v4">
      <PageHeroV4
        title="Resources"
        description="Published notes from the ELSxGlobal blog. Whitepaper PDFs are not offered until a real file is attached."
        eyebrow="Resources"
      />

      <section className="v4-section">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-end mb-10">
            <div>
              <h2 className="v4-display text-3xl font-bold text-text-primary-v4 mb-2">Published articles</h2>
              <p className="text-text-secondary-v4">Each card opens a real /blog article.</p>
            </div>
            <Link href="/blog" className="text-signal hover:underline flex items-center gap-2 font-medium">
              View all articles <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {posts.length === 0 ? (
            <p className="text-sm text-text-secondary-v4">No articles are published yet.</p>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {posts.map((post) => (
                <PanelCard key={post.slug} className="p-6 hover:border-signal/50 transition-colors">
                  <div className="flex justify-between items-center mb-4">
                    <span className="text-xs font-bold uppercase tracking-wider text-signal bg-signal/10 px-2 py-1 rounded-chip">
                      {post.category}
                    </span>
                    <span className="text-xs text-text-muted-v4">{post.publishedAt}</span>
                  </div>
                  <h3 className="text-xl font-bold text-text-primary-v4 mb-3">{post.title}</h3>
                  <p className="text-sm text-text-secondary-v4 mb-4">{post.description}</p>
                  <Link href={`/blog/${post.slug}`} className="text-sm font-semibold text-signal flex items-center gap-1">
                    Read article <ArrowRight className="w-4 h-4" />
                  </Link>
                </PanelCard>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="v4-section bg-ink-surface-2 border-t border-hairline">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <Mail className="w-12 h-12 text-signal mx-auto mb-6" />
          <h2 className="v4-display text-3xl font-bold mb-4 text-text-primary-v4">Ask for a briefing</h2>
          <p className="text-text-secondary-v4 mb-8">
            There is no newsletter list on this site. Email {CONTACT.email.general} or use the contact form.
          </p>
          <Link href="/contact" className="v4-btn-primary rounded-btn px-6 py-3 inline-flex items-center gap-2">
            Contact <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>
    </main>
  );
}
