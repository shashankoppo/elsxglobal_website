'use client';

import { EmailRoutingDesk } from '../email-desk';

export default function EmailLeafPage({ params }: { params: { leaf: string } }) {
  return <EmailRoutingDesk leaf={params.leaf} />;
}
