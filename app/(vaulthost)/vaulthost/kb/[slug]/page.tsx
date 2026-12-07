import type { Metadata } from 'next';
import { KB_ARTICLES } from '../kb-data';
import { ArticleClient } from './article-client';
import { createMetadata } from '@/lib/seo';

export function generateStaticParams() {
  return KB_ARTICLES.map((article) => ({ slug: article.slug }));
}

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const article = KB_ARTICLES.find((a) => a.slug === params.slug);
  if (!article) {
    return createMetadata({
      title: 'Article Not Found | VaultHost KB',
      description: 'The requested knowledge base article could not be found.',
      canonical: 'https://elsxglobal.com/vaulthost/kb/',
    });
  }
  return createMetadata({
    title: `${article.title} | VaultHost Knowledge Base`,
    description: article.excerpt,
    canonical: `https://elsxglobal.com/vaulthost/kb/${article.slug}/`,
    keywords: article.tags,
  });
}

export default function ArticleDetailPage({ params }: { params: { slug: string } }) {
  return <ArticleClient slug={params.slug} />;
}
