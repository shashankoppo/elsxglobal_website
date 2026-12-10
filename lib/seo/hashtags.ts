/**
 * Brand & topic hashtag clusters for social meta, blog tags, and AI crawlers.
 * Keep factual — no fake #1 / #best claims.
 */

export const BRAND_HASHTAGS = [
  '#ELSxGlobal',
  '#VaultHost',
  '#EvolucentSphere',
  '#IndiaCloud',
  '#INRBilling',
  '#DataSovereignty',
] as const

export const TOPIC_HASHTAGS = {
  hosting: ['#ManagedHosting', '#VPS', '#DedicatedServer', '#WordPressHosting', '#CloudHosting'],
  ai: ['#EnterpriseAI', '#AIOps', '#MLOps', '#LLMGateway'],
  software: ['#CustomSoftware', '#SaaS', '#NextJS', '#DigitalTransformation'],
  bpo: ['#BPO', '#KPO', '#ManagedServices'],
  security: ['#CyberSecurity', '#ZeroTrust', '#ISO27001Aligned'],
  devops: ['#DevOps', '#SRE', '#Observability', '#CI_CD'],
} as const

export type TopicHashtagKey = keyof typeof TOPIC_HASHTAGS

/** Flatten brand + selected topic tags for meta keywords / social copy. */
export function buildHashtagSet(topics: TopicHashtagKey[] = []): string[] {
  const set = new Set<string>([...BRAND_HASHTAGS])
  for (const t of topics) {
    for (const tag of TOPIC_HASHTAGS[t] || []) set.add(tag)
  }
  return Array.from(set)
}

/** Space-separated hashtags for og:description append or twitter. */
export function hashtagsAsString(topics: TopicHashtagKey[] = []): string {
  return buildHashtagSet(topics).join(' ')
}

/** Keywords without # for <meta name="keywords"> */
export function hashtagsAsKeywords(topics: TopicHashtagKey[] = []): string[] {
  return buildHashtagSet(topics).map((h) => h.replace(/^#/, ''))
}
