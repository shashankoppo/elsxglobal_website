'use client';

import { DedicatedProductLeaf } from '@/components/portal/leaves/DedicatedProductLeaf';

export function TunnelsDeskLeaf({ leaf }: { leaf: string }) {
  return <DedicatedProductLeaf deskId="tunnels" leaf={leaf} />;
}
