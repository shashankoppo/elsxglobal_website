'use client';

import { DedicatedProductLeaf } from '@/components/portal/leaves/DedicatedProductLeaf';

export function CdnDeskLeaf({ leaf }: { leaf: string }) {
  return <DedicatedProductLeaf deskId="cache" leaf={leaf} />;
}
