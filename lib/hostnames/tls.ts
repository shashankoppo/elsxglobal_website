import tls from 'tls';
import { X509Certificate } from 'crypto';

export type TlsProbe = {
  ok: boolean;
  certStatus: 'present' | 'failed' | 'mismatch' | 'expired';
  certDetail: string;
  subject: string;
  issuer: string;
  notAfter: string | null;
  fingerprint: string;
};

function peerCert(socket: tls.TLSSocket): X509Certificate | null {
  try {
    const cert = socket.getPeerX509Certificate();
    return cert || null;
  } catch {
    return null;
  }
}

function isoDate(value: string): string | null {
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

export function handshakeHostname(hostname: string, address: string, timeoutMs = 4000): Promise<TlsProbe> {
  return new Promise((resolve) => {
    const fail = (detail: string, status: TlsProbe['certStatus'] = 'failed'): TlsProbe => ({
      ok: false,
      certStatus: status,
      certDetail: detail,
      subject: '',
      issuer: '',
      notAfter: null,
      fingerprint: '',
    });

    const socket = tls.connect({
      host: address,
      port: 443,
      servername: hostname,
      rejectUnauthorized: true,
      timeout: timeoutMs,
    });

    const finish = (result: TlsProbe) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(result);
    };

    socket.once('timeout', () => finish(fail('TLS handshake timed out on port 443.')));
    socket.once('error', (error) => {
      const message = error instanceof Error ? error.message : 'TLS handshake failed.';
      const mismatch = /altname|hostname|certificate/i.test(message) && /does not|mismatch|altnames/i.test(message);
      finish(fail(mismatch ? 'The presented certificate does not cover this hostname.' : 'TLS handshake failed on port 443.', mismatch ? 'mismatch' : 'failed'));
    });
    socket.once('secureConnect', () => {
      if (!socket.authorized) {
        finish(fail(socket.authorizationError ? String(socket.authorizationError) : 'The TLS certificate was not authorized.', 'failed'));
        return;
      }
      const cert = peerCert(socket);
      if (!cert) {
        finish(fail('The TLS handshake completed without a peer certificate.'));
        return;
      }
      const matched = cert.checkHost(hostname);
      if (!matched) {
        finish({
          ok: false,
          certStatus: 'mismatch',
          certDetail: 'The presented certificate does not cover this hostname.',
          subject: cert.subject,
          issuer: cert.issuer,
          notAfter: isoDate(cert.validTo),
          fingerprint: cert.fingerprint256 || '',
        });
        return;
      }
      const notAfter = Date.parse(cert.validTo);
      if (Number.isFinite(notAfter) && notAfter < Date.now()) {
        finish({
          ok: false,
          certStatus: 'expired',
          certDetail: 'The presented certificate is expired.',
          subject: cert.subject,
          issuer: cert.issuer,
          notAfter: isoDate(cert.validTo),
          fingerprint: cert.fingerprint256 || '',
        });
        return;
      }
      finish({
        ok: true,
        certStatus: 'present',
        certDetail: 'A trusted TLS handshake presented a certificate that covers this hostname.',
        subject: cert.subject,
        issuer: cert.issuer,
        notAfter: isoDate(cert.validTo),
        fingerprint: cert.fingerprint256 || '',
      });
    });
  });
}
