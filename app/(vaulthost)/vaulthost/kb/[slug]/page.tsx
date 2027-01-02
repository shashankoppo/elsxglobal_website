import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isStaffKbArticle, KB_ARTICLES, listPublicKbArticles } from '../kb-data';
import { ArticleClient } from './article-client';
import { createMetadata } from '@/lib/seo';

export const dynamicParams = false;

export function generateStaticParams() {
  return listPublicKbArticles().map((article) => ({ slug: article.slug }));
}

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const article = isStaffKbArticle(params.slug)
    ? undefined
    : KB_ARTICLES.find((a) => a.slug === params.slug);
  if (!article) notFound();
  return createMetadata({
    title: `${article.title} | VaultHost Knowledge Base`,
    description: article.excerpt,
    canonical: `https://elsxglobal.com/vaulthost/kb/${article.slug}/`,
    keywords: article.tags,
  });
}

export default function ArticleDetailPage({ params }: { params: { slug: string } }) {
  const article = isStaffKbArticle(params.slug)
    ? undefined
    : KB_ARTICLES.find((a) => a.slug === params.slug);
  if (!article) notFound();
  return <ArticleClient slug={params.slug} />;
}
