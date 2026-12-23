/** Re-export SSOT from lib — keeps app pages stable; agents must not import app/. */
export type { KBArticle } from '@/lib/content/kb-articles';
export { KB_ARTICLES, listPublicKbArticles, isStaffKbArticle } from '@/lib/content/kb-articles';
