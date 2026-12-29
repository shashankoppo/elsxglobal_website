'use client';

import { useEffect, useState } from 'react';
import { cachedPublicJson } from '@/lib/http/publicCache';

type Badge = {
  id: string;
  name: string;
  logo_url?: string;
  verify_url?: string;
};

export function PublicTrustBadges({ className = '' }: { className?: string }) {
  const [badges, setBadges] = useState<Badge[]>([]);
  const [tagline, setTagline] = useState('');
  const [orgName, setOrgName] = useState('');

  useEffect(() => {
    let cancelled = false;
    cachedPublicJson<{ trust_badges?: Badge[]; tagline?: string; org_name?: string }>('/api/site/public/', 60_000)
      .then((data) => {
        if (cancelled || !data) return;
        setBadges(Array.isArray(data.trust_badges) ? data.trust_badges : []);
        setTagline(typeof data.tagline === 'string' ? data.tagline : '');
        setOrgName(typeof data.org_name === 'string' ? data.org_name : '');
      })
      .catch(() => {
        /* public chrome stays on the static fallback */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!badges.length && !tagline && !orgName) return null;

  return (
    <div className={className}>
      {orgName ? <p className="text-xs font-semibold tracking-wide text-text-secondary-v4">{orgName}</p> : null}
      {tagline ? <p className="text-xs text-text-muted-v4 mt-1">{tagline}</p> : null}
      {badges.length > 0 ? (
        <ul className="mt-3 flex flex-wrap gap-2">
          {badges.map((badge) => {
            const inner = (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-ink-surface-2 px-2 py-1 text-[11px] text-text-secondary-v4">
                {badge.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={badge.logo_url} alt="" className="h-4 w-4 object-contain" />
                ) : null}
                {badge.name}
              </span>
            );
            return (
              <li key={badge.id}>
                {badge.verify_url ? (
                  <a href={badge.verify_url} target="_blank" rel="noopener noreferrer">
                    {inner}
                  </a>
                ) : (
                  inner
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
