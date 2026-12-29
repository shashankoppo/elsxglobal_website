/** Live public DNS health check for a domain. */

import { Resolver } from 'dns/promises';

export type HealthCheck = { id: string; label: string; state: 'pass' | 'warn' | 'fail' | 'info'; detail: string };

export async function checkDomainHealth(domain: string, expectedNs: string[] = []) {
  const resolver = new Resolver({ timeout: 3000, tries: 1 });
  const safe = <T>(p: Promise<T>, fallback: T) => p.catch(() => fallback);
  const [ns, a, aaaa, mx, txt, dmarc, caa, www] = await Promise.all([
    safe(resolver.resolveNs(domain), [] as string[]),
    safe(resolver.resolve4(domain), [] as string[]),
    safe(resolver.resolve6(domain), [] as string[]),
    safe(resolver.resolveMx(domain), [] as Array<{ exchange: string; priority: number }>),
    safe(resolver.resolveTxt(domain), [] as string[][]),
    safe(resolver.resolveTxt(`_dmarc.${domain}`), [] as string[][]),
    safe(resolver.resolveCaa(domain), [] as Array<{ issue?: string; issuewild?: string }>),
    safe(resolver.resolve(domain ? `www.${domain}` : domain), [] as string[]),
  ]);
  const flat = (rows: string[][]) => rows.map((r) => r.join(''));
  const spf = flat(txt).filter((t) => t.toLowerCase().startsWith('v=spf1'));
  const dmarcRow = flat(dmarc).find((t) => t.toLowerCase().startsWith('v=dmarc1'));
  const liveNs = ns.map((h) => h.toLowerCase()).sort();
  const want = expectedNs.map((h) => h.toLowerCase()).sort();
  const checks: HealthCheck[] = [
    !liveNs.length
      ? { id: 'ns', label: 'Nameservers', state: 'fail', detail: 'No nameservers are answering for this domain.' }
      : want.length && want.join() !== liveNs.join()
        ? { id: 'ns', label: 'Nameservers', state: 'warn', detail: `Public DNS shows ${liveNs.join(', ')}. Recent changes may still be spreading.` }
        : { id: 'ns', label: 'Nameservers', state: 'pass', detail: liveNs.join(', ') },
    a.length || aaaa.length
      ? { id: 'web', label: 'Website address', state: 'pass', detail: [...a, ...aaaa].slice(0, 4).join(', ') }
      : { id: 'web', label: 'Website address', state: 'warn', detail: 'No A or AAAA record on the root domain.' },
    { id: 'www', label: 'www', state: www.length ? 'pass' : 'info', detail: www.length ? `Resolves to ${www[0]}` : 'www does not resolve.' },
    { id: 'mx', label: 'Email routing', state: mx.length ? 'pass' : 'info', detail: mx.length ? mx.sort((x, y) => x.priority - y.priority).map((m) => m.exchange).slice(0, 3).join(', ') : 'No MX records. This domain does not receive email.' },
    spf.length > 1
      ? { id: 'spf', label: 'SPF', state: 'fail', detail: 'More than one SPF record. Combine them into one.' }
      : spf.length ? { id: 'spf', label: 'SPF', state: 'pass', detail: spf[0] }
        : { id: 'spf', label: 'SPF', state: 'warn', detail: 'No SPF record. Add one to reduce email spoofing.' },
    dmarcRow ? { id: 'dmarc', label: 'DMARC', state: 'pass', detail: dmarcRow } : { id: 'dmarc', label: 'DMARC', state: 'warn', detail: 'No DMARC policy published.' },
    { id: 'caa', label: 'CAA', state: caa.length ? 'pass' : 'info', detail: caa.length ? caa.map((c) => c.issue || c.issuewild || '').filter(Boolean).join(', ') || 'Published' : 'Any certificate authority may issue certificates.' },
  ];
  const scored = checks.filter((c) => c.state !== 'info');
  const score = Math.round((scored.reduce((n, c) => n + (c.state === 'pass' ? 1 : c.state === 'warn' ? 0.5 : 0), 0) / Math.max(1, scored.length)) * 100);
  return { domain, score, checks, checkedAt: new Date().toISOString() };
}
