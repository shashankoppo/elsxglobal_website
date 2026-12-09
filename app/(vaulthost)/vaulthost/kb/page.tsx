'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Search,
  BookOpen,
  Cpu,
  BrainCircuit,
  ShieldCheck,
  Database,
  Receipt,
  ArrowRight,
  FileText,
  Terminal,
  ExternalLink,
  Clock,
  Sparkles,
  Headphones,
  CheckCircle2,
  Layers,
  LifeBuoy,
  HelpCircle,
  FolderKanban,
  MessageSquare,
  Globe,
  Tag,
  ChevronRight,
} from 'lucide-react';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import { KB_ARTICLES } from './kb-data';

const CATEGORIES = [
  { id: 'all', label: 'All Guides', icon: FolderKanban, desc: 'Complete knowledge catalog' },
  { id: 'getting-started', label: 'Getting Started & Migration', icon: BookOpen, desc: 'Quickstarts, DNS cutover, Next.js, and Terraform' },
  { id: 'edge-compute', label: 'Edge Compute & Workers', icon: Cpu, desc: 'V8 isolates, VaultKV, D1 SQLite, and streaming APIs' },
  { id: 'ai-gateway', label: 'AI Gateway & LLMs', icon: BrainCircuit, desc: 'OpenAI proxy, semantic caching, and model failovers' },
  { id: 'security', label: 'Security & Zero Trust', icon: ShieldCheck, desc: 'WireGuard tunnels, WAF rules, and Post-Quantum TLS' },
  { id: 'storage', label: 'Storage & Databases', icon: Database, desc: 'VaultR2 S3 API, D1 SQLite, and Vectorize indexes' },
  { id: 'billing', label: 'Billing & Account', icon: Receipt, desc: 'GST invoices, budget alerts, and team RBAC permissions' },
];

const POPULAR_TAGS = ['Workers', 'DNS', 'S3 API', 'Tunnel', 'Post-Quantum', 'Billing', 'Next.js', 'D1 SQLite'];

const GUIDES = KB_ARTICLES;

export default function KnowledgeBasePage() {
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('q');
    if (q) setSearchQuery(q);
  }, []);

  const filteredGuides = useMemo(() => {
    return GUIDES.filter((guide) => {
      const matchesCategory = activeCategory === 'all' || guide.category === activeCategory;
      const q = searchQuery.toLowerCase().trim();
      if (!q) return matchesCategory;

      const matchesQuery =
        guide.title.toLowerCase().includes(q) ||
        guide.excerpt.toLowerCase().includes(q) ||
        guide.tags.some((t) => t.toLowerCase().includes(q)) ||
        guide.categoryLabel.toLowerCase().includes(q);

      return matchesCategory && matchesQuery;
    });
  }, [activeCategory, searchQuery]);

  return (
    <div className="v4-page pb-32">
      {/* Hero Section */}
      <PageHeroV4
        eyebrow="Knowledge Base"
        eyebrowIcon="file-text"
        title={
          <>
            Documentation, Guides, and <span className="text-signal">Tutorials</span>
          </>
        }
        description="Step-by-step documentation, architecture blueprints, CLI manuals, and API references to help you build, deploy, and scale on VaultHost."
      >
        {/* Interactive Search Bar & Popular Tags */}
        <div className="mt-8 max-w-2xl mx-auto">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-text-muted-v4" />
            <input
              type="text"
              placeholder="Search 30+ guides (e.g. Next.js, S3 API, WireGuard, GST)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-3.5 text-sm sm:text-base rounded-xl bg-ink-surface border border-hairline text-text-primary-v4 placeholder:text-text-muted-v4 focus:outline-none focus:border-signal shadow-lg"
            />
          </div>

          {/* Quick Tags */}
          <div className="flex flex-wrap items-center justify-center gap-2 mt-4 text-xs">
            <span className="text-text-muted-v4 font-mono text-[11px] uppercase mr-1">Popular:</span>
            {POPULAR_TAGS.map((tag) => (
              <button
                key={tag}
                onClick={() => setSearchQuery(tag)}
                className="px-2.5 py-1 rounded-chip border border-hairline bg-ink-surface-2 text-text-secondary-v4 hover:text-signal hover:border-signal transition-colors font-mono text-[11px]"
              >
                #{tag}
              </button>
            ))}
          </div>
        </div>
      </PageHeroV4>

      {/* 6 Knowledge Category Cards */}
      <section className="v4-section-sm border-t border-hairline bg-ink-surface/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {CATEGORIES.filter((c) => c.id !== 'all').map((cat) => {
              const count = GUIDES.filter((g) => g.category === cat.id).length;
              const isSelected = activeCategory === cat.id;

              return (
                <div
                  key={cat.id}
                  onClick={() => {
                    setActiveCategory(cat.id);
                    setSearchQuery('');
                  }}
                  className={`p-5 rounded-2xl border cursor-pointer transition-all ${
                    isSelected
                      ? 'border-signal bg-ink-surface shadow-md ring-1 ring-signal/50'
                      : 'border-hairline bg-ink-surface/50 hover:border-hairline-2 hover:bg-ink-surface'
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-xl bg-ink-surface-2 border border-hairline flex items-center justify-center text-signal shrink-0">
                      <cat.icon className="h-5 w-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold text-text-primary-v4 truncate">{cat.label}</h3>
                        <span className="text-[11px] font-mono text-text-muted-v4">{count} guides</span>
                      </div>
                      <p className="text-xs text-text-secondary-v4 mt-1 leading-relaxed">{cat.desc}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Interactive Catalog Section */}
      <section className="v4-section">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Category Filter Tabs */}
          <div className="flex flex-wrap gap-2 mb-8 border-b border-hairline pb-4">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`px-4 py-2 rounded-btn text-xs font-medium transition-all ${
                  activeCategory === cat.id
                    ? 'v4-btn-primary text-text-primary-v4'
                    : 'bg-ink-surface-2 border border-hairline text-text-secondary-v4 hover:text-text-primary-v4 hover:border-hairline-2'
                }`}
              >
                {cat.label} {cat.id === 'all' ? `(${GUIDES.length})` : ''}
              </button>
            ))}
          </div>

          {/* Guide Cards Grid */}
          <div className="grid md:grid-cols-2 gap-5">
            {filteredGuides.map((guide) => (
              <Link
                key={guide.slug}
                href={`/vaulthost/kb/${guide.slug}`}
                className="group rounded-2xl border border-hairline bg-ink-surface/50 p-6 hover:border-signal/50 hover:bg-ink-surface transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <span className="v4-readout text-[10px] uppercase font-mono px-2 py-0.5 rounded border border-hairline bg-ink-surface-2 text-signal">
                      {guide.categoryLabel}
                    </span>
                    <div className="flex items-center gap-3 text-xs text-text-muted-v4 font-mono">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {guide.readTime}
                      </span>
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded ${
                          guide.difficulty === 'Beginner'
                            ? 'bg-emerald-500/10 text-emerald-400'
                            : guide.difficulty === 'Intermediate'
                            ? 'bg-sky-500/10 text-sky-400'
                            : 'bg-purple-500/10 text-purple-400'
                        }`}
                      >
                        {guide.difficulty}
                      </span>
                    </div>
                  </div>

                  <h3 className="text-base font-semibold text-text-primary-v4 group-hover:text-signal transition-colors leading-snug">
                    {guide.title}
                  </h3>
                  <p className="text-xs text-text-secondary-v4 mt-2 leading-relaxed">
                    {guide.excerpt}
                  </p>
                </div>

                <div className="mt-5 pt-3 border-t border-hairline/60 flex items-center justify-between">
                  <div className="flex flex-wrap gap-1.5">
                    {guide.tags.map((tag) => (
                      <span key={tag} className="text-[10px] font-mono text-text-muted-v4">
                        #{tag}
                      </span>
                    ))}
                  </div>
                  <span className="text-xs text-signal font-medium inline-flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                    Read Guide <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>

          {filteredGuides.length === 0 && (
            <div className="text-center py-16 border border-hairline rounded-2xl bg-ink-surface">
              <HelpCircle className="h-10 w-10 text-text-muted-v4 mx-auto mb-3" />
              <h3 className="text-base font-semibold text-text-primary-v4">No tutorials match your search query</h3>
              <p className="text-sm text-text-muted-v4 mt-1">
                Try searching for general keywords like &quot;Workers&quot;, &quot;S3&quot;, or &quot;DNS&quot;.
              </p>
              <button
                onClick={() => {
                  setSearchQuery('');
                  setActiveCategory('all');
                }}
                className="mt-4 px-4 py-2 rounded-btn bg-ink-surface-2 border border-hairline text-xs text-signal hover:bg-ink-surface"
              >
                Reset Search Filters
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Support Escalation Card */}
      <section className="v4-section-sm bg-ink-surface/40 border-t border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-hairline bg-ink-surface p-8 flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-signal/10 border border-signal/30 flex items-center justify-center text-signal shrink-0">
                <Headphones className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-text-primary-v4">Can&apos;t find what you need?</h3>
                <p className="text-xs sm:text-sm text-text-secondary-v4 mt-1">
                  Our 24/7 cloud architects and system engineers are available to review architecture blueprints, debug DNS issues, and assist migrations.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <Link
                href="/portal/support"
                className="px-5 py-2.5 rounded-btn v4-btn-primary text-xs font-medium inline-flex items-center gap-2"
              >
                Open Priority Ticket <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/contact"
                className="px-5 py-2.5 rounded-btn v4-btn-secondary text-xs font-medium"
              >
                Contact
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Premium CTA */}
      <section className="v4-section">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div
            className="rounded-3xl border border-hairline p-8 sm:p-12 text-center relative overflow-hidden"
            style={{ background: 'linear-gradient(135deg, rgba(10,18,36,0.98), rgba(6,12,24,1))' }}
          >
            <div className="relative z-10 max-w-2xl mx-auto">
              <span className="v4-readout text-xs px-2.5 py-1 rounded-chip border border-hairline bg-ink-surface-2 text-signal">
                Start Deploying
              </span>
              <h2 className="text-3xl sm:text-4xl font-bold v4-display text-text-primary-v4 mt-4 mb-4">
                Ready to Build on VaultHost?
              </h2>
              <p className="text-sm sm:text-base text-text-secondary-v4 mb-8 leading-relaxed">
                Use a guide that lists steps. If a product is not self-serve, open a support ticket.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Link
                  href="/portal/signup"
                  className="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-btn v4-btn-primary text-sm font-medium"
                >
                  Create Free Account <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/vaulthost/vps"
                  className="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-btn v4-btn-secondary text-sm font-medium"
                >
                  Explore VPS &amp; Compute
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
