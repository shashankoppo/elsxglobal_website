export function daysUntilExpiry(notAfter: string): number | null {
  const ms = Date.parse(notAfter);
  if (!Number.isFinite(ms)) return null;
  return Math.round((ms - Date.now()) / 86400000);
}

export function sslHandshakeNotice(probe: {
  hostname: string;
  handshakeOk: string;
  certIssuer: string;
  certNotAfter: string;
  certDetail: string;
}): string {
  if (probe.handshakeOk === 'true') {
    const expiry = probe.certNotAfter ? ` Expires ${probe.certNotAfter}.` : '';
    return `Handshake succeeded for ${probe.hostname}. Issuer ${probe.certIssuer || 'not recorded'}.${expiry}`;
  }
  return `${probe.certDetail} Status stays pending or failed until a handshake succeeds.`;
}
