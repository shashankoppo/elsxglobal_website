import type { MetadataRoute } from 'next'
import { CONTACT } from '@/lib/contact'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${CONTACT.company.brand} — Enterprise technology & VaultHost`,
    short_name: CONTACT.company.brand,
    description:
      'Enterprise software, AI, BPO/KPO, and VaultHost cloud hosting by EvolucentSphere Pvt. Ltd.',
    start_url: '/',
    display: 'standalone',
    background_color: '#0a0f1a',
    theme_color: '#0a0f1a',
    lang: 'en-IN',
    categories: ['business', 'productivity', 'developer'],
    icons: [
      { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
      { src: '/apple-touch-icon.svg', sizes: '180x180', type: 'image/svg+xml' },
      { src: '/og-image.jpg', sizes: '1200x630', type: 'image/jpeg' },
    ],
  }
}
