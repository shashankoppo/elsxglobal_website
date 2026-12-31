'use client';

import { AnalyticsDesk } from '../analytics-desk';

export default function AnalyticsLeafPage({ params }: { params: { leaf: string } }) {
  return <AnalyticsDesk initialLeaf={params.leaf} />;
}
