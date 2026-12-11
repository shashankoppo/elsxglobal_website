'use client';

import { useState, useEffect, useMemo } from 'react';
import {
  Zap, ArrowRight, Globe, Database, Shield, GitBranch, BrainCircuit, Check,
  Server, HardDrive, Lock, Network, Cpu, Layout, Boxes, Eye, Monitor,
  Mail, RefreshCw, Layers, ShieldCheck, Bot, Sparkles, Terminal, Activity,
  ArrowUpRight, BarChart3, CheckCircle2, Cloud,
  Copy, Search, Clock, Key,
  Workflow, MessageSquare
} from 'lucide-react';
import Link from 'next/link';
import { PanelCard } from '@/components/ui/panel-card';
import { InfrastructureSliderV4 } from '@/components/vaulthost/infrastructure-slider-v4';
import { motion, useReducedMotion, AnimatePresence } from 'framer-motion';
import { CONTACT } from '@/lib/contact';
import { OFFICE_REGISTRY } from '@/lib/locations/registry';
import { paiseToRupees, PLAN_REGISTRY } from '@/lib/platform/plan-registry';

/* ══ REAL-TIME TICKER READOUTS ══ */
const TYPING_TEXTS = [
  'Published plans, INR billing, and a portal for the server you paid for.',
  'Create actions stay closed until a paid order exists on the same login.',
  'Support tickets are opened from the portal. A measured uptime percentage is not published.',
];

function TypingReadout() {
  const [textIdx, setTextIdx] = useState(0);
  const [displayText, setDisplayText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) { setDisplayText(TYPING_TEXTS[0]); return; }
    const fullText = TYPING_TEXTS[textIdx];
    const timer = setTimeout(() => {
      if (!isDeleting) {
        if (displayText.length < fullText.length) {
          setDisplayText(fullText.slice(0, displayText.length + 1));
        } else {
          setTimeout(() => setIsDeleting(true), 2400);
        }
      } else {
        if (displayText.length > 0) {
          setDisplayText(fullText.slice(0, displayText.length - 1));
        } else {
          setIsDeleting(false);
          setTextIdx((prev) => (prev + 1) % TYPING_TEXTS.length);
        }
      }
    }, isDeleting ? 25 : 55);

    return () => clearTimeout(timer);
  }, [displayText, isDeleting, textIdx, reduced]);

  return (
    <div className="flex items-center gap-2 font-mono text-xs sm:text-sm text-text-secondary-v4 px-4 py-2 rounded-xl bg-ink-surface/80 border border-hairline/80 backdrop-blur-md">
      <span className="text-signal font-bold select-none">&gt;</span>
      <span className="text-text-primary-v4">{displayText}</span>
      <span className="inline-block w-2 h-4 bg-signal animate-pulse" />
    </div>
  );
}

/* ══ PLATFORM TELEMETRY STATS ══ */
const PLATFORM_STATS = [
  { value: 'INR', label: 'Invoices', sub: 'Razorpay, with 18% GST' },
  { value: 'Portal', label: 'After payment', sub: 'The order stays on this login' },
  { value: 'Staff', label: 'Server delivery', sub: 'Hostname, IP, and console are saved' },
  { value: 'SSH', label: 'Once assigned', sub: 'Root login appears on the service page' },
  { value: 'Console', label: 'Web access', sub: 'Guacamole at lab.elsxglobal.com' },
  { value: 'Support', label: 'People', sub: CONTACT.email.support },
];

const PUBLISHED_VPS = PLAN_REGISTRY.filter((plan) => plan.category === 'vps' && plan.is_active);

/* ══ 6 COMPREHENSIVE PRODUCT PILLARS (Top 0.5% Cloud Platform) ══ */
const PRODUCT_CATEGORIES = [
  {
    id: 'compute',
    name: 'Compute & Serverless',
    icon: Cpu,
    tagline: 'V8 isolates, serverless containers, Jamstack SSR, and distributed functions',
    products: [
      {
        title: 'VaultWorkers',
        desc: 'Execute JavaScript, TypeScript, Python & Rust at regional global edge locations. cold starts depend on the host.',
        href: '/vaulthost/workers',
        icon: Zap,
        badge: 'Edge V8',
      },
      {
        title: 'Serverless Functions',
        desc: 'Event-driven compute with automated micro-scaling, zero idle costs, and 15-minute execution limits.',
        href: '/vaulthost/serverless',
        icon: Cloud,
        badge: 'Zero-Ops',
      },
      {
        title: 'VaultContainers (K8s)',
        desc: 'Fully managed Kubernetes with GPU node pools, auto-scaling 0→1000 pods, and private container registry.',
        href: '/vaulthost/containers',
        icon: Boxes,
        badge: 'Managed K8s',
      },
      {
        title: 'VaultPages',
        desc: 'Git-connected Jamstack & SSR deployments with preview URLs per pull request and global caching.',
        href: '/vaulthost/pages',
        icon: Layout,
        badge: 'Next.js & SSR',
      },
      {
        title: 'VPS & Cloud VMs',
        desc: 'Dedicated vCPU and NVMe storage with full root access, snapshot backups, and custom ISOs in Mumbai & global.',
        href: '/vaulthost/vps',
        icon: Monitor,
        badge: 'KVM Slices',
      },
      {
        title: 'VaultCron',
        desc: 'Declarative cron triggers that execute Workers on precision schedules without dedicated cron servers.',
        href: '/vaulthost/workers',
        icon: Clock,
        badge: 'Scheduled',
      },
    ],
  },
  {
    id: 'storage',
    name: 'Storage & Databases',
    icon: HardDrive,
    tagline: 'Distributed SQLite, S3-compatible storage, key-value, and vector DB',
    products: [
      {
        title: 'VaultR2 Object Storage',
        desc: 'S3-compatible object storage with ZERO egress fees. Store petabytes without surprise bandwidth invoices.',
        href: '/vaulthost/storage',
        icon: HardDrive,
        badge: 'Zero Egress',
      },
      {
        title: 'VaultKV Store',
        desc: 'Key-value rows saved on the account after a paid plan. Read time is not published.',
        href: '/vaulthost/kv',
        icon: Database,
        badge: 'Account KV',
      },
      {
        title: 'VaultD1 Edge SQL',
        desc: 'Serverless SQLite at the edge. Write once, query from every continent. Drizzle & Prisma native.',
        href: '/vaulthost/database',
        icon: Database,
        badge: 'Edge SQLite',
      },
      {
        title: 'VaultVectorize',
        desc: 'High-dimensional vector database for semantic search, RAG pipelines, and AI recommendation engines.',
        href: '/vaulthost/vectorize',
        icon: BrainCircuit,
        badge: 'AI Vectors',
      },
      {
        title: 'VaultQueues',
        desc: 'Durable message queuing with exactly-once delivery, dead-letter queues, and Workers consumption.',
        href: '/vaulthost/queues',
        icon: Layers,
        badge: 'Durable Queue',
      },
      {
        title: 'Managed Databases',
        desc: 'Automated clustering for PostgreSQL, MySQL, Redis, and MongoDB with point-in-time recovery.',
        href: '/vaulthost/managed-databases',
        icon: Server,
        badge: 'When configured',
      },
    ],
  },
  {
    id: 'network',
    name: 'Network & Routing',
    icon: Network,
    tagline: 'Global Anycast DNS, CDN, smart load balancing, and secure ingress',
    products: [
      {
        title: 'VaultDNS',
        desc: 'DNS records can be stored for the account. Resolution time and an uptime percentage are not published. PowerDNS is used only when it is configured.',
        href: '/vaulthost/dns',
        icon: Network,
        badge: 'Not measured',
      },
      {
        title: 'Global Edge CDN',
        desc: 'Content delivery across regional PoPs with HTTP/3, QUIC, tiered cache, and Brotli compression.',
        href: '/vaulthost/edge',
        icon: Globe,
        badge: 'HTTP/3 & QUIC',
      },
      {
        title: 'VaultLoadBalancer',
        desc: 'Intelligent traffic steering with active health-check failover, geo-steering, and session persistence.',
        href: '/vaulthost/load-balancer',
        icon: RefreshCw,
        badge: 'Active Steering',
      },
      {
        title: 'VaultTunnel (Zero-Port)',
        desc: 'Expose private local services, databases, or k8s clusters to the edge without opening firewall ports.',
        href: '/vaulthost/tunnel',
        icon: Lock,
        badge: 'cloudflared Compatible',
      },
      {
        title: 'VaultDomains',
        desc: 'Register and manage 400+ TLDs (.com, .in, .io) with free WHOIS privacy and automated DNSSEC.',
        href: '/vaulthost/domains',
        icon: Globe,
        badge: 'Free WHOIS',
      },
      {
        title: 'SSL/TLS Automated Certs',
        desc: 'Automated Let’s Encrypt wildcard certificates, custom cert upload, and 0-RTT TLS session resumption.',
        href: '/vaulthost/ssl',
        icon: Key,
        badge: 'Auto-Renew',
      },
    ],
  },
  {
    id: 'security',
    name: 'Security & Zero Trust',
    icon: Shield,
    tagline: 'Unmetered DDoS mitigation, WAF, bot defense, and identity access proxy',
    products: [
      {
        title: 'DDoS Protection',
        desc: 'A capacity figure is not published. This is not a measured scrubbing network.',
        href: '/vaulthost/ddos',
        icon: ShieldCheck,
        badge: 'Always-On Free',
      },
      {
        title: 'Cloud WAF',
        desc: 'Managed rulesets for OWASP Top 10, zero-day CVE patches in <6 hours, and custom regex expressions.',
        href: '/vaulthost/security',
        icon: Shield,
        badge: 'OWASP Top 10',
      },
      {
        title: 'Bot Management',
        desc: 'ML-based behavioral fingerprinting, JavaScript challenge, and credential stuffing defense.',
        href: '/vaulthost/bot-management',
        icon: Eye,
        badge: 'ML Detection',
      },
      {
        title: 'Zero Trust Access',
        desc: 'Replace corporate VPNs. Identity-aware access proxy with SSO, MFA, and device posture checks.',
        href: '/vaulthost/zero-trust',
        icon: Lock,
        badge: 'No VPN Needed',
      },
      {
        title: 'Post-Quantum Encryption',
        desc: 'Hybrid post-quantum key encapsulation (ML-KEM-768 + X25519) and digital signatures (ML-DSA-65).',
        href: '/docs/developer',
        icon: Key,
        badge: 'PQC Ready',
      },
      {
        title: 'Action Gateway Security',
        desc: 'Cryptographic execution plane that prevents AI agents or scripts from executing unverified infrastructure mutations.',
        href: '/docs/ai-agent',
        icon: ShieldCheck,
        badge: 'Decoupled Intel',
      },
    ],
  },
  {
    id: 'ai',
    name: 'AI & Autonomous Agents',
    icon: Bot,
    tagline: 'Universal AI gateway, serverless inference, and multi-agent execution safety',
    products: [
      {
        title: 'VaultAI Gateway',
        desc: 'Completions run only through a provider that is configured. A savings percentage is not published.',
        href: '/vaulthost/ai-gateway',
        icon: Bot,
        badge: 'Configured models',
      },
      {
        title: 'VaultInference (Edge AI)',
        desc: 'Run Llama 3.3, Whisper, and SDXL models serverlessly at edge PoPs. Pay strictly per generated token.',
        href: '/vaulthost/inference',
        icon: Cpu,
        badge: 'Serverless GPUs',
      },
      {
        title: 'VaultAI Pipelines',
        desc: 'Visual workflow canvas for document ETL, multi-agent chains, content summarization, and vector ingestion.',
        href: '/vaulthost/ai-pipelines',
        icon: GitBranch,
        badge: 'No-Code Canvas',
      },
      {
        title: 'VaultAIOps',
        desc: 'AI-assisted cloud management. Autonomous agents query metrics, propose changes, and execute via Action Gateway.',
        href: '/vaulthost/ai-ops',
        icon: BrainCircuit,
        badge: 'Safe Agent Exec',
      },
      {
        title: 'MCP Server Ecosystem',
        desc: 'Anthropic Model Context Protocol server exposing VaultHost tools to Claude Desktop, Cursor, and Windsurf.',
        href: '/docs/ai-agent',
        icon: Terminal,
        badge: 'JSON-RPC 2.0',
      },
      {
        title: 'Semantic Cache Layer',
        desc: 'Semantic cache timing is not published.',
        href: '/vaulthost/ai-gateway',
        icon: Sparkles,
        badge: 'Not measured',
      },
    ],
  },
  {
    id: 'developer',
    name: 'Developer Platform & Media',
    icon: Terminal,
    tagline: 'Video streaming, image transforms, analytics, and CI/CD pipelines',
    products: [
      {
        title: 'VaultStream (Video)',
        desc: 'Global video ingestion, automated HLS/DASH adaptive bitrate transcoding, and responsive player SDK.',
        href: '/vaulthost/stream',
        icon: Monitor,
        badge: 'HLS Transcode',
      },
      {
        title: 'VaultImages',
        desc: 'On-the-fly image resizing, smart AI cropping, and WebP/AVIF compression straight from the edge CDN.',
        href: '/vaulthost/images',
        icon: Eye,
        badge: 'WebP & AVIF',
      },
      {
        title: 'VaultAnalytics',
        desc: 'Privacy-first, cookieless web analytics with Core Web Vitals monitoring and zero consent banners needed.',
        href: '/vaulthost/analytics',
        icon: BarChart3,
        badge: 'Cookieless',
      },
      {
        title: 'Custom Email Routing',
        desc: 'Receive @yourdomain emails and forward to any inbox or parse incoming emails programmatically with Workers.',
        href: '/vaulthost/email-routing',
        icon: Mail,
        badge: 'Serverless Mail',
      },
      {
        title: 'VaultMonitor (Observability)',
        desc: 'Full-stack infrastructure APM, log streaming, distributed tracing, and OpenTelemetry instrumentation.',
        href: '/vaulthost/monitoring',
        icon: Activity,
        badge: 'OpenTelemetry',
      },
      {
        title: 'CI/CD Pipelines',
        desc: 'Automated test, build, and deploy cycles triggered by Git push. 60-second delivery to production.',
        href: '/vaulthost/ci-cd',
        icon: RefreshCw,
        badge: 'Git-to-Edge',
      },
    ],
  },
  {
    id: 'saas',
    name: 'Open-Source SaaS Platform',
    icon: Layers,
    tagline: 'Enterprise-grade managed open-source alternatives for Indian data sovereignty',
    products: [
      {
        title: 'VaultBase (Managed Supabase)',
        desc: 'Postgres 16, Auth, Realtime, Storage, and Edge Functions on Indian Tier-IV data centers.',
        href: '/vaulthost/managed-supabase',
        icon: Database,
        badge: 'Supabase PaaS',
      },
      {
        title: 'VaultGit',
        desc: 'Self-hosted Git with CI/CD Actions, code review, issues, and container registry. Code stays in India.',
        href: '/vaulthost/vaultgit',
        icon: GitBranch,
        badge: 'Gitea Git',
      },
      {
        title: 'VaultAutomation',
        desc: 'Managed n8n workflow canvas. Connect 400+ apps visually without code or Zapier price penalties.',
        href: '/vaulthost/vaultautomation',
        icon: Workflow,
        badge: 'Managed n8n',
      },
      {
        title: 'VaultAnalytics',
        desc: 'Cookieless web analytics (Plausible) and SQL business intelligence dashboards (Metabase) unified.',
        href: '/vaulthost/vaultanalytics',
        icon: BarChart3,
        badge: 'Plausible + Metabase',
      },
      {
        title: 'VaultChat',
        desc: 'Enterprise messaging built on Mattermost. Slack-compatible channels and threads with Indian data residency.',
        href: '/vaulthost/vaultchat',
        icon: MessageSquare,
        badge: 'Mattermost Chat',
      },
    ],
  },
];

/* ══ CLOUDFLARE / AWS COMPARISON MATRIX ══ */
const COMPARISONS = [
  {
    feature: 'Published price',
    vaulthost: 'Plan catalog, in paise',
    cloudflare: 'Their public price',
    aws: 'Their public price',
    highlight: true,
  },
  {
    feature: 'Free edge requests',
    vaulthost: 'Not published',
    cloudflare: 'See Cloudflare',
    aws: 'See AWS',
    highlight: false,
  },
  {
    feature: 'Uptime percentage',
    vaulthost: 'Not published',
    cloudflare: 'See Cloudflare',
    aws: 'See AWS',
    highlight: false,
  },
  {
    feature: 'Billing currency',
    vaulthost: 'INR through Razorpay',
    cloudflare: 'Their checkout',
    aws: 'Their checkout',
    highlight: true,
  },
];

export default function VaultHostHomeContent() {
  const [activeCategory, setActiveCategory] = useState('compute');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedCmd, setCopiedCmd] = useState(false);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 2000);
  };

  const filteredCategories = useMemo(() => {
    if (!searchQuery.trim()) return PRODUCT_CATEGORIES;
    const q = searchQuery.toLowerCase();
    return PRODUCT_CATEGORIES.map((cat) => ({
      ...cat,
      products: cat.products.filter(
        (p) => p.title.toLowerCase().includes(q) || p.desc.toLowerCase().includes(q) || p.badge.toLowerCase().includes(q)
      ),
    })).filter((cat) => cat.products.length > 0);
  }, [searchQuery]);

  const currentCategoryData =
    filteredCategories.find((c) => c.id === activeCategory) || filteredCategories[0] || PRODUCT_CATEGORIES[0];

  return (
    <div className="v4-page pb-32">
      {/* ═══════════════════════════════════════════════════════════════════════
          1. HERO SECTION (Planet-Grade High-Tech Cockpit)
          ═══════════════════════════════════════════════════════════════════════ */}
      <section
        className="relative pt-8 pb-20 overflow-hidden border-b border-hairline"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 0%, rgba(56, 189, 248, 0.14) 0%, rgba(10, 18, 36, 0) 70%), linear-gradient(to right, rgba(255,255,255,0.02) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.02) 1px, transparent 1px)',
          backgroundSize: '100% 100%, 48px 48px, 48px 48px',
        }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Top Announcement Bar */}
          <div className="flex justify-center mb-8">
            <Link
              href="/vaulthost/workers"
              className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full border border-signal/30 bg-signal/10 hover:bg-signal/15 transition-all text-xs text-text-primary-v4 group"
            >
              <span className="flex h-2 w-2 rounded-full bg-signal animate-ping" />
              <span className="font-semibold text-signal uppercase tracking-wider text-[11px]">VaultHost 4.0</span>
              <span className="text-hairline-2">|</span>
              <span className="text-text-secondary-v4">Portal for the service you paid for</span>
              <ArrowRight className="h-3.5 w-3.5 text-signal transition-transform group-hover:translate-x-1" />
            </Link>
          </div>

          {/* Main Headline */}
          <div className="text-center max-w-4xl mx-auto">
            <h1 className="text-4xl sm:text-6xl lg:text-7xl v4-display text-text-primary-v4 tracking-tight leading-[1.08]">
              Cloudflare Speed. AWS Scale.{' '}
              <span className="block mt-2 text-transparent bg-clip-text bg-gradient-to-r from-signal via-cyan-300 to-emerald-400">
                Zero Egress Taxes.
              </span>
            </h1>
            <p className="mt-5 text-base sm:text-lg text-text-secondary-v4 max-w-2xl mx-auto leading-relaxed">
              Planetary edge infrastructure engineered for high-performance applications.
              Paid hosting with INR billing, a portal for the server you purchased, and support when a product is not self-serve.
            </p>

            {/* CTAs and Actions */}
            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href="/portal/signup"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-btn v4-btn-primary text-sm font-semibold shadow-glow hover:shadow-lg transition-all"
              >
              Start with a published plan. <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#products"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-btn v4-btn-secondary text-sm font-medium border border-hairline hover:border-signal/40 transition-colors"
              >
                Explore 32 Cloud Services
              </a>
              <Link
                href="/vaulthost/compare"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-btn border border-hairline bg-ink-surface text-sm text-text-secondary-v4 hover:text-signal transition-colors"
              >
                Compare vs AWS &amp; Cloudflare
              </Link>
            </div>

            {/* Trust highlights */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-5 text-xs text-text-muted-v4 font-medium">
              <span className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-good" /> Prices from the plan catalog</span>
              <span className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-good" /> 18% GST on checkout</span>
              <span className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-good" /> Server details saved in your portal</span>
            </div>

            {/* CLI Fast-Track Command */}
            <div className="mt-6 inline-flex items-center gap-3 px-4 py-2.5 rounded-xl bg-ink-surface-2/90 border border-hairline font-mono text-xs sm:text-sm text-text-secondary-v4 max-w-full sm:max-w-xl mx-auto shadow-md overflow-x-auto">
              <span className="text-signal select-none font-bold">$</span>
              <code className="text-good font-semibold whitespace-nowrap text-xs sm:text-sm">Open /portal after you pay</code>
              <button
                onClick={() => copyToClipboard('https://www.elsxglobal.com/portal')}
                className="ml-auto flex items-center gap-1 text-[11px] text-text-muted-v4 hover:text-signal transition-colors px-2 py-0.5 rounded bg-ink border border-hairline shrink-0"
                title="Copy command"
              >
                {copiedCmd ? <Check className="h-3 w-3 text-good" /> : <Copy className="h-3 w-3" />}
                <span className="hidden sm:inline">{copiedCmd ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            {/* Typing Readout ticker */}
            <div className="mt-5 flex justify-center">
              <TypingReadout />
            </div>
          </div>

                    <div className="mt-14 max-w-5xl mx-auto rounded-3xl border border-hairline bg-ink-surface shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-hairline bg-ink-surface-2/70">
              <h2 className="text-base sm:text-lg font-semibold text-text-primary-v4">What is included when you order</h2>
              <p className="text-xs sm:text-sm text-text-secondary-v4 mt-1">Published VPS prices, then the exact fields your portal fills in after payment.</p>
            </div>
            <div className="p-4 sm:p-6 grid lg:grid-cols-2 gap-6">
              <ol className="space-y-3 text-sm text-text-secondary-v4">
                {[
                  ['1. Pay a published plan', 'Checkout is in INR and adds 18% GST. The order is tied to the email you sign in with.'],
                  ['2. Open the portal', 'Dashboard and Services list that order immediately. An address is not invented at payment time.'],
                  ['3. Staff save the server', 'Hostname, IPv4, SSH user, OS, and the Guacamole link are written on the service.'],
                  ['4. You connect', 'Copy the SSH command from the service page, or open the web console once that URL is saved.'],
                ].map(([title, body]) => (
                  <li key={title} className="rounded-xl border border-hairline bg-ink p-3">
                    <p className="font-semibold text-text-primary-v4">{title}</p>
                    <p className="mt-1 text-xs leading-relaxed">{body}</p>
                  </li>
                ))}
              </ol>
              <div className="space-y-3">
                {PUBLISHED_VPS.map((plan) => (
                  <Link key={plan.id} href={`/vaulthost/checkout?plan=${plan.id}`} className="block rounded-xl border border-hairline bg-ink p-3 hover:border-signal">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="font-semibold text-text-primary-v4">{plan.name}</p>
                      <p className="font-mono text-sm text-signal">{paiseToRupees(plan.price_monthly_paise)}/mo</p>
                    </div>
                    <p className="mt-1 text-xs text-text-muted-v4">{plan.features.slice(0, 3).join(' · ')}</p>
                  </Link>
                ))}
                <p className="text-xs text-text-muted-v4">
                  Questions before you pay: {CONTACT.phone.primary} · {CONTACT.email.support}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

{/* ═══════════════════════════════════════════════════════════════════════
          2. PLANETARY TELEMETRY STRIP (Edge Live Metrics)
          ═══════════════════════════════════════════════════════════════════════ */}
      <section className="py-6 sm:py-8 border-b border-hairline bg-ink-surface/70 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4 text-center">
            {PLATFORM_STATS.map((stat) => (
              <div key={stat.label} className="p-3 rounded-2xl bg-ink-surface-2/40 border border-hairline/60">
                <p className="text-2xl sm:text-3xl font-extrabold v4-display text-signal font-mono">{stat.value}</p>
                <p className="text-xs font-semibold text-text-primary-v4 uppercase tracking-wider mt-1">{stat.label}</p>
                <p className="text-[10px] text-text-muted-v4 mt-0.5">{stat.sub}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          3. COMPREHENSIVE PRODUCT SUITE MATRIX (32 Production Products)
          ═══════════════════════════════════════════════════════════════════════ */}
      <section id="products" className="py-12 sm:py-16 lg:py-24 bg-ink">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-10">
            <span className="v4-readout text-[11px] font-semibold uppercase tracking-widest text-signal px-3 py-1 rounded-full border border-signal/30 bg-signal/10 inline-block mb-3">
              Full Cloud Ecosystem
            </span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl v4-display text-text-primary-v4">
              Everything Cloudflare &amp; AWS Offer — <span className="text-signal">Unified.</span>
            </h2>
            <p className="mt-4 text-base sm:text-lg text-text-secondary-v4 leading-relaxed">
              Explore 32 production-grade cloud primitives engineered for low latency, zero egress taxes, and AI-native safety.
            </p>

            {/* Product Quick-Search Bar */}
            <div className="mt-6 max-w-md mx-auto relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted-v4" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search any service (e.g. DNS, Workers, AI, Storage, K8s)..."
                className="w-full pl-10 pr-4 py-2.5 rounded-full border border-hairline bg-ink-surface text-sm text-text-primary-v4 placeholder:text-text-muted-v4 focus:outline-none focus:border-signal transition-colors shadow-sm"
              />
            </div>
          </div>

          {/* Category Tabs */}
          <div className="flex flex-wrap items-center justify-center gap-2 mb-10">
            {filteredCategories.map((cat) => {
              const active = activeCategory === cat.id;
              const Icon = cat.icon;
              return (
                <button
                  key={cat.id}
                  onClick={() => setActiveCategory(cat.id)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-medium transition-all duration-200 border ${
                    active
                      ? 'bg-signal/20 text-signal border-signal/50 shadow-sm font-semibold'
                      : 'bg-ink-surface border-hairline text-text-secondary-v4 hover:text-text-primary-v4 hover:border-hairline-2'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${active ? 'text-signal' : 'text-text-muted-v4'}`} />
                  {cat.name}
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-ink-surface-2 text-text-muted-v4">
                    {cat.products.length}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Category Subhead */}
          <div className="flex items-center justify-between mb-6 pb-3 border-b border-hairline">
            <div>
              <h3 className="text-lg font-bold text-text-primary-v4 flex items-center gap-2">
                <currentCategoryData.icon className="h-5 w-5 text-signal" />
                {currentCategoryData.name}
              </h3>
              <p className="text-xs text-text-muted-v4 mt-0.5">{currentCategoryData.tagline}</p>
            </div>
            <span className="text-xs font-mono text-signal bg-signal/10 px-2.5 py-1 rounded-full border border-signal/20">
              {currentCategoryData.products.length} Services Live
            </span>
          </div>

          {/* Product Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {currentCategoryData.products.map((p) => {
              const Icon = p.icon;
              return (
                <Link key={p.title} href={p.href} className="group block h-full">
                  <PanelCard className="p-6 h-full flex flex-col justify-between border-hairline hover:border-signal/50 transition-all duration-200 group-hover:-translate-y-1">
                    <div>
                      <div className="flex items-start justify-between gap-3 mb-4">
                        <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-hairline bg-ink-surface-2 group-hover:bg-signal/15 group-hover:text-signal group-hover:border-signal/30 transition-all">
                          <Icon className="h-5 w-5 text-signal" />
                        </div>
                        <span className="v4-readout text-[10px] px-2.5 py-1 rounded-full border border-hairline bg-ink-surface-2 text-text-muted-v4 group-hover:border-signal/30 group-hover:text-signal transition-colors font-mono">
                          {p.badge}
                        </span>
                      </div>
                      <h4 className="text-base font-bold text-text-primary-v4 group-hover:text-signal transition-colors flex items-center gap-1.5">
                        {p.title}
                        <ArrowUpRight className="h-3.5 w-3.5 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all text-signal" />
                      </h4>
                      <p className="mt-2 text-xs sm:text-sm text-text-secondary-v4 leading-relaxed">{p.desc}</p>
                    </div>
                    <div className="mt-5 pt-3 border-t border-hairline/60 flex items-center justify-between text-xs text-signal font-semibold">
                      <span>Explore service</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                    </div>
                  </PanelCard>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          4. DECOUPLED INTELLIGENCE ARCHITECTURAL BLUEPRINT
          ═══════════════════════════════════════════════════════════════════════ */}
      <section className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-12">
            <span className="v4-readout text-[11px] font-semibold uppercase tracking-widest text-signal px-3 py-1 rounded-full border border-signal/30 bg-signal/10 inline-block mb-3">
              Core Architectural Invariant
            </span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl v4-display text-text-primary-v4">
              Decoupled Intelligence: AI Agents Never Touch Raw Infra
            </h2>
            <p className="mt-3 text-text-secondary-v4 text-sm sm:text-base leading-relaxed">
              Every other cloud allows AI models direct terminal or DB access, courting catastrophic hallucination outages.
              VaultHost enforces a strictly separated 3-Plane security architecture.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Plane 1 */}
            <PanelCard className="p-6 border-hairline relative">
              <div className="flex items-center gap-2 text-xs font-mono font-bold text-signal mb-3">
                <BrainCircuit className="h-4 w-4" /> PLANE 1: REASONING PLANE
              </div>
              <h3 className="text-lg font-bold text-text-primary-v4 mb-2">Autonomous AI Models</h3>
              <p className="text-xs text-text-secondary-v4 leading-relaxed mb-4">
                Claude, GPT-4, Gemini, or open-weight models query metrics, analyze logs, and formulate ActionIntents.
                They operate as zero-privilege entities.
              </p>
              <div className="p-3 rounded-xl bg-ink font-mono text-xs sm:text-sm text-green-400 border border-hairline overflow-x-auto">
                <code>ActionIntent: DeployWorker &#123; env: prod &#125;</code>
              </div>
            </PanelCard>

            {/* Plane 2 */}
            <PanelCard className="p-6 border-signal/40 bg-signal/5 relative ring-1 ring-signal/30">
              <div className="flex items-center gap-2 text-xs font-mono font-bold text-signal mb-3">
                <ShieldCheck className="h-4 w-4" /> PLANE 2: ACTION GATEWAY
              </div>
              <h3 className="text-lg font-bold text-text-primary-v4 mb-2">Deterministic Execution Plane</h3>
              <p className="text-xs text-text-secondary-v4 leading-relaxed mb-4">
                Validates tenant boundary, classifies Risk Tiers (0-3), demands TOTP step-up authentication,
                and commits signed entries to an immutable HMAC-SHA256 chained audit ledger.
              </p>
              <div className="p-3 rounded-xl bg-ink font-mono text-xs sm:text-sm text-signal border border-hairline overflow-x-auto">
                <code>RiskTier: Tier 2 (Require 2FA Challenge)</code>
              </div>
            </PanelCard>

            {/* Plane 3 */}
            <PanelCard className="p-6 border-hairline relative">
              <div className="flex items-center gap-2 text-xs font-mono font-bold text-signal mb-3">
                <Server className="h-4 w-4" /> PLANE 3: INFRASTRUCTURE PLANE
              </div>
              <h3 className="text-lg font-bold text-text-primary-v4 mb-2">Physical Edge Fleet</h3>
              <p className="text-xs text-text-secondary-v4 leading-relaxed mb-4">
                Anycast edge nodes, V8 isolate runtimes, K8s GPU clusters, and NVMe storage execute strictly
                authorized, verified, and audited changes with instant rollback capability.
              </p>
              <div className="p-3 rounded-xl bg-ink font-mono text-xs sm:text-sm text-text-muted-v4 border border-hairline overflow-x-auto">
                <code>Status: Not published</code>
              </div>
            </PanelCard>
          </div>

          <div className="mt-8 text-center">
            <Link
              href="/docs/ai-agent"
              className="inline-flex items-center gap-2 text-sm text-signal hover:underline font-semibold"
            >
              Read full Action Gateway Protocol &amp; Risk Taxonomy specification <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          5. TECHNICAL COMPARISON: VAULTHOST VS. CLOUDFLARE VS. AWS
          ═══════════════════════════════════════════════════════════════════════ */}
      <section className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-12">
            <h2 className="text-3xl sm:text-4xl lg:text-5xl v4-display text-text-primary-v4">
              Why Modern Teams Choose <span className="text-signal">VaultHost</span>
            </h2>
            <p className="mt-3 text-text-secondary-v4 text-sm sm:text-base">
              Predictable pricing, zero egress fees, built-in AI gateway, and post-quantum encryption.
            </p>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-hairline bg-ink-surface shadow-lg">
            <table className="w-full min-w-[560px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-hairline bg-ink-surface-2 text-text-muted-v4 v4-readout text-[11px] uppercase tracking-wider">
                  <th className="py-4 px-6">Capability / Metric</th>
                  <th className="py-4 px-6 text-signal font-bold bg-signal/10">VaultHost Cloud</th>
                  <th className="py-4 px-6">Cloudflare</th>
                  <th className="py-4 px-6">AWS / Hyperscalers</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {COMPARISONS.map((row) => (
                  <tr key={row.feature} className="hover:bg-ink-surface-2/40 transition-colors">
                    <td className="py-4 px-6 font-semibold text-text-primary-v4">{row.feature}</td>
                    <td className="py-4 px-6 font-semibold text-signal bg-signal/5 flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-good" />
                      {row.vaulthost}
                    </td>
                    <td className="py-4 px-6 text-text-secondary-v4">{row.cloudflare}</td>
                    <td className="py-4 px-6 text-text-muted-v4">{row.aws}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-8 text-center">
            <Link
              href="/vaulthost/compare"
              className="inline-flex items-center gap-2 text-sm text-signal hover:underline font-semibold"
            >
              See detailed technical comparison matrix with feature-by-feature breakdown <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          6. CONFIGURE YOUR CUSTOM INFRASTRUCTURE SLIDER
          ═══════════════════════════════════════════════════════════════════════ */}
      <section className="py-12 sm:py-16 lg:py-24 bg-ink-surface/50 border-t border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10 max-w-2xl mx-auto">
            <h2 className="text-3xl sm:text-4xl lg:text-5xl v4-display text-text-primary-v4">Real-Time Infrastructure Calculator</h2>
            <p className="mt-3 text-text-secondary-v4 text-sm sm:text-base">
              Drag the sliders to estimate custom computing power, bandwidth, and edge nodes. No hidden add-ons.
            </p>
          </div>
          <InfrastructureSliderV4 />
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          7. GLOBAL REGIONAL HEALTH & LOWEST-LATENCY RADAR
          ═══════════════════════════════════════════════════════════════════════ */}
      <section className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
            <div>
              <h2 className="text-2xl sm:text-3xl lg:text-4xl v4-display text-text-primary-v4 flex items-center gap-2.5">
                <Activity className="h-5 w-5 text-signal" /> Offices you can reach
              </h2>
              <p className="text-xs sm:text-sm text-text-muted-v4 mt-1">
                Visits are by appointment. Phone and email are the same on every office.
              </p>
            </div>
            <Link
              href="/vaulthost/status"
              className="inline-flex items-center gap-1.5 text-xs font-mono text-signal hover:underline"
            >
              View Detailed System Status <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
            {Object.values(OFFICE_REGISTRY).map((office) => (
              <div key={office.id} className="p-4 rounded-2xl bg-ink-surface border border-hairline space-y-1">
                <div className="font-semibold text-text-primary-v4">{office.city}</div>
                <div className="text-xs text-text-secondary-v4">{office.region}, {office.country}</div>
                <div className="text-xs text-text-muted-v4">{office.focus}</div>
                <div className="text-xs text-signal">{office.timezone}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          8. HIGH-CONVERSION ENTERPRISE CALL TO ACTION
          ═══════════════════════════════════════════════════════════════════════ */}
      <section className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div
            className="p-10 sm:p-12 text-center rounded-3xl border border-signal/40 shadow-2xl relative overflow-hidden"
            style={{ background: 'linear-gradient(135deg, rgba(14,24,48,0.98), rgba(8,14,28,1))' }}
          >
            <div
              className="absolute top-0 inset-x-0 h-px"
              style={{ background: 'linear-gradient(90deg, transparent, hsl(var(--v4-signal)), transparent)' }}
            />
            <span className="v4-readout text-[11px] font-semibold uppercase tracking-widest text-signal px-3.5 py-1 rounded-full border border-signal/30 bg-signal/15 inline-block mb-4">
              Get Started in 60 Seconds
            </span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl v4-display text-text-primary-v4 tracking-tight">
              Ready to Escape the Hyperscaler Tax?
            </h2>
            <p className="mt-4 text-text-secondary-v4 max-w-xl mx-auto leading-relaxed text-sm sm:text-base">
              Open a published plan, then use the portal for the service on that account. A free request allowance and an uptime percentage are not published.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3.5 justify-center">
              <Link
                href="/portal/signup"
                className="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-btn v4-btn-primary text-sm font-semibold shadow-glow"
              >
                Deploy Free in 60 Seconds <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/contact"
                className="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-btn v4-btn-secondary text-sm font-medium"
              >
                Talk to Solutions Architect
              </Link>
            </div>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-6 text-xs text-text-muted-v4 font-medium">
              {['Prices from the plan catalog', 'Uptime percentage not published', 'Latency not measured here', 'Support from the portal'].map((item) => (
                <span key={item} className="flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-good" /> {item}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
