import net from 'net';
import { CONTACT } from '@/lib/contact';
import { sanitizeHostname } from '@/lib/catalog/names';

export function platformHostname(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL || CONTACT.website.main;
  try {
    return new URL(raw).hostname.toLowerCase();
  } catch {
    return 'www.elsxglobal.com';
  }
}

export function normalizeDnsName(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\.$/, '');
}

export function parseCustomerHostname(raw: unknown): string | null {
  const host = sanitizeHostname(raw);
  if (!host) return null;
  if (net.isIP(host)) return null;
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.lan')) {
    return null;
  }
  if (host === platformHostname()) return null;
  return host;
}

export function parseOrigin(raw: unknown): string | null {
  const value = String(raw || '').trim();
  if (!value) return '';
  const host = sanitizeHostname(value);
  return host;
}

export function isPublicAddress(ip: string): boolean {
  const a = ip.toLowerCase().replace(/^::ffff:/, '');
  if (net.isIPv4(a)) {
    const [x, y] = a.split('.').map(Number);
    return !(
      x === 0 ||
      x === 10 ||
      x === 127 ||
      x >= 224 ||
      (x === 100 && y >= 64 && y <= 127) ||
      (x === 169 && y === 254) ||
      (x === 172 && y >= 16 && y <= 31) ||
      (x === 192 && (y === 168 || y === 0)) ||
      (x === 198 && (y === 18 || y === 19))
    );
  }
  if (!net.isIPv6(a)) return false;
  return !(a === '::' || a === '::1' || /^(fc|fd|fe[89ab]|ff|64:ff9b|2002|2001:0?:|::)/.test(a));
}
