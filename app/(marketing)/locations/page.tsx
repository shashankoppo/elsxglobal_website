import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/metadata';
import LocationsPageClient from './locations-client';

export const metadata: Metadata = buildMetadata({
  title: 'Offices & Advisory Coverage — India, UAE, Singapore',
  description:
    'ELSxGlobal offices from the locations registry: Jabalpur registered office, Mumbai, Pune, Bengaluru, Gurugram, Dubai, and Singapore advisory coverage.',
  path: '/locations',
  keywords: [
    'ELSxGlobal offices',
    'ELSxGlobal Jabalpur registered office',
    'IT delivery centers India',
    'global consulting offices',
    'Mumbai Bangalore Pune software offices',
  ],
});

export default function LocationsPage() {
  return <LocationsPageClient />;
}
