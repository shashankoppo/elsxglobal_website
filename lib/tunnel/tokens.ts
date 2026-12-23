import crypto from 'crypto';

export function hashTunnelToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

export function generateTunnelToken(): string {
  return crypto.randomBytes(32).toString('hex');
}
