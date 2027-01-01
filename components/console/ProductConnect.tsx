'use client';

import { useEffect, useState } from 'react';
import { DeskCode } from '@/components/console/DeskKit';
import { publishedBrowserOrigin } from '@/lib/platform/publicSite';
import { productProtocol, type ProductProtocolId } from '@/lib/portal/productProtocol';

export function ProductConnect({
  product,
  resource,
}: {
  product: ProductProtocolId;
  resource?: string;
}) {
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(publishedBrowserOrigin(window.location.origin)), []);
  if (!origin) return null;
  const protocol = productProtocol(product, origin, resource || '');
  return (
    <div className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-4">
      <div>
        <p className="text-xs font-semibold text-text-primary-v4">{protocol.title}</p>
        <p className="mt-1 text-[11px] text-text-secondary-v4">{protocol.auth}</p>
        <p className="mt-1 font-mono text-[11px] text-text-muted-v4 break-all">{protocol.endpoint}</p>
      </div>
      <ol className="space-y-2 text-xs text-text-secondary-v4">
        {protocol.steps.map((step, index) => (
          <li key={step.title}>
            <p className="font-semibold text-text-primary-v4">{index + 1}. {step.title}</p>
            <p className="mt-0.5">{step.detail}</p>
          </li>
        ))}
      </ol>
      {protocol.samples.map((sample) => (
        <DeskCode key={sample.label} label={sample.label} value={sample.value} />
      ))}
    </div>
  );
}
