import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { buildMetadata, buildBreadcrumbJsonLd } from '@/lib/metadata';
import { JsonLd } from '@/components/seo/JsonLd';
import { getBlogPost, listBlogPosts } from '@/lib/content/blog-posts';

export function generateStaticParams() {
  return listBlogPosts().map((p) => ({ slug: p.slug }));
}

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const post = getBlogPost(params.slug);
  if (!post) return { title: 'Article not found' };
  return buildMetadata({
    title: post.title,
    description: post.description,
    path: `/blog/${post.slug}`,
    type: 'article',
    publishedAt: post.publishedAt,
    authors: [post.author],
    keywords: post.keywords,
  });
}

export default function BlogArticlePage({ params }: { params: { slug: string } }) {
  const post = getBlogPost(params.slug);
  if (!post) notFound();

  const articleLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: post.description,
    datePublished: post.publishedAt,
    author: { '@type': 'Organization', name: post.author },
    publisher: { '@type': 'Organization', name: 'ELSxGlobal' },
  };

  return (
    <main className="v4-page bg-ink text-text-primary-v4">
      <JsonLd
        data={[
          buildBreadcrumbJsonLd([
            { name: 'Home', path: '/' },
            { name: 'Blog', path: '/blog' },
            { name: post.title, path: `/blog/${post.slug}` },
          ]),
          articleLd,
        ]}
      />
      <article className="max-w-3xl mx-auto px-4 sm:px-6 py-16 md:py-24">
        <p className="text-xs font-semibold uppercase tracking-wider text-signal mb-3">{post.category}</p>
        <h1 className="v4-display text-3xl md:text-5xl text-text-primary-v4 mb-4">{post.title}</h1>
        <p className="text-text-secondary-v4 text-lg mb-6">{post.description}</p>
        <p className="text-xs text-text-muted-v4 mb-12">
          {post.author} ·{' '}
          {new Date(post.publishedAt).toLocaleDateString('en-IN', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
          })}{' '}
          · {post.readingMinutes} min read
        </p>

        <div className="space-y-10">
          {post.sections.map((section) => (
            <section key={section.heading} className="space-y-3">
              <h2 className="text-xl font-semibold text-text-primary-v4">{section.heading}</h2>
              {section.body.map((para) => (
                <p key={para.slice(0, 40)} className="text-text-secondary-v4 leading-relaxed">
                  {para}
                </p>
              ))}
            </section>
          ))}
        </div>

        <footer className="mt-16 pt-8 border-t border-hairline flex flex-wrap gap-4 text-sm">
          <Link href="/blog" className="text-signal font-semibold">
            ← All insights
          </Link>
          <Link href="/vaulthost" className="text-text-muted-v4 hover:text-signal">
            VaultHost
          </Link>
          <Link href="/partners" className="text-text-muted-v4 hover:text-signal">
            Partners
          </Link>
        </footer>
      </article>
    </main>
  );
}
