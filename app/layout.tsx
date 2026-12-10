import './globals.css';
import type { Metadata } from 'next';
import { Inter, Space_Grotesk, IBM_Plex_Mono } from 'next/font/google';
import { ThemeProvider } from '@/components/theme-provider';
import { LeadProvider } from '@/components/site/lead-context';
import { LeadDialog } from '@/components/site/lead-dialog';
import { WhatsAppButton } from '@/components/site/whatsapp-button';
import { EnterpriseAssistant } from '@/components/site/enterprise-assistant';
import { ScrollToTop } from '@/components/ui/scroll-to-top';
import { JsonLd } from '@/components/seo/JsonLd';
import { defaultOrganization, parentOrganization } from '@/lib/seo';
import { CONTACT } from '@/lib/contact';
import { SITE_URL, DEFAULT_OG_IMAGE } from '@/lib/metadata';
import { hashtagsAsKeywords, BRAND_HASHTAGS } from '@/lib/seo/hashtags';
import { getClaim } from '@/lib/claims';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
  preload: true,
  adjustFontFallback: true,
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
  weight: ['400', '500', '600'],
  preload: true,
});

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-display',
  display: 'swap',
  preload: true,
});

const countries = getClaim('countries')?.value ?? '40+';
const clients = getClaim('clients')?.value ?? '~150+';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'ELSxGlobal | Enterprise AI, Software, BPO & VaultHost Cloud',
    template: '%s | ELSxGlobal',
  },
  description:
    `ELSxGlobal by ${CONTACT.company.legal} — custom software, AI automation, BPO/KPO, consultancy, and VaultHost premium cloud hosting. Serving ${countries} countries with INR+GST billing and local engineering support.`,
  keywords: [
    'ELSxGlobal',
    'EvolucentSphere',
    'VaultHost',
    'enterprise software India',
    'managed hosting India',
    'AI automation',
    'BPO services',
    'KPO analytics',
    'digital transformation',
    'India cloud hosting',
    ...hashtagsAsKeywords(),
  ],
  authors: [{ name: 'ELSxGlobal', url: SITE_URL }],
  creator: 'ELSxGlobal',
  publisher: CONTACT.company.legal,
  applicationName: 'ELSxGlobal',
  category: 'technology',
  referrer: 'origin-when-cross-origin',
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/logo.svg', type: 'image/svg+xml' },
    ],
    apple: [{ url: '/apple-touch-icon.svg', type: 'image/svg+xml' }],
  },
  manifest: '/manifest.webmanifest',
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: SITE_URL,
    siteName: 'ELSxGlobal',
    title: 'ELSxGlobal | Enterprise Technology & VaultHost Cloud',
    description: `Software, AI, BPO/KPO, and VaultHost cloud by ${CONTACT.company.legal}. ${clients} clients · ${countries} countries. ${BRAND_HASHTAGS.slice(0, 4).join(' ')}`,
    images: [
      {
        url: DEFAULT_OG_IMAGE,
        width: 1200,
        height: 630,
        alt: 'ELSxGlobal — Enterprise technology ecosystem',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ELSxGlobal | Enterprise Technology & VaultHost Cloud',
    description: `AI, software, BPO/KPO + VaultHost cloud. ${clients} clients · ${countries} countries.`,
    images: [DEFAULT_OG_IMAGE],
    creator: '@elsxglobal',
    site: '@elsxglobal',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
  alternates: {
    canonical: SITE_URL,
    languages: {
      'en-IN': SITE_URL,
      en: SITE_URL,
    },
  },
  other: {
    'organization:name': CONTACT.company.brand,
    'organization:parent': CONTACT.company.legal,
    'organization:parent_url': CONTACT.website.parent,
    'theme-color': '#0a0f1a',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en-IN"
      suppressHydrationWarning
      className={`${inter.variable} ${ibmPlexMono.variable} ${spaceGrotesk.variable}`}
    >
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5" />
        <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content="#0a0f1a" media="(prefers-color-scheme: dark)" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href={SITE_URL} />
        <link rel="alternate" type="text/plain" href="/llms.txt" title="LLM content guide" />
        <JsonLd
          data={[
            defaultOrganization,
            parentOrganization,
            {
              '@context': 'https://schema.org',
              '@type': 'WebSite',
              name: 'ELSxGlobal',
              url: SITE_URL,
              publisher: {
                '@type': 'Organization',
                name: CONTACT.company.brand,
                url: SITE_URL,
              },
              inLanguage: 'en-IN',
            },
            {
              '@context': 'https://schema.org',
              '@type': 'SoftwareApplication',
              name: 'VaultHost',
              applicationCategory: 'DeveloperApplication',
              operatingSystem: 'Web',
              url: `${SITE_URL}/vaulthost`,
              offers: {
                '@type': 'Offer',
                priceCurrency: 'INR',
                availability: 'https://schema.org/InStock',
                url: `${SITE_URL}/vaulthost/pricing`,
              },
              provider: {
                '@type': 'Organization',
                name: 'ELSxGlobal',
                url: SITE_URL,
              },
            },
          ]}
        />
      </head>
      <body className="font-sans antialiased bg-background text-foreground min-h-screen">
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem={false}
          disableTransitionOnChange
          storageKey="elsxglobal-theme"
        >
          <LeadProvider>
            {children}
            <LeadDialog />
            <EnterpriseAssistant />
            <WhatsAppButton />
            <ScrollToTop />
          </LeadProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
