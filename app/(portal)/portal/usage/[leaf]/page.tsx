'use client';

import { UsageDesk } from '../usage-desk';

export default function UsageLeafPage({ params }: { params: { leaf: string } }) {
  return <UsageDesk initialLeaf={params.leaf} />;
}
