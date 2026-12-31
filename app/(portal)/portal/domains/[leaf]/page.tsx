'use client';

import { DomainLeavesDesk } from '../domain-leaves';

export default function DomainLeafPage({ params }: { params: { leaf: string } }) {
  return <DomainLeavesDesk leaf={params.leaf} />;
}
