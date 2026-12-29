import { SITE_URL } from '@/lib/metadata';
import { signingKey, signJwt } from './secrets';
import type { ZtApp } from './store';

export const oidcIssuer = (appId: string) => `${SITE_URL}/api/access/oidc/${appId}`;

/** Short-lived signed identity that an origin can verify with the application's public keys. */
export async function identityAssertion(app: ZtApp, claims: Record<string, unknown>): Promise<string> {
  const key = await signingKey(app.userId);
  const now = Math.floor(Date.now() / 1000);
  return signJwt(key, { ...claims, iss: oidcIssuer(app.id), aud: app.id, iat: now, exp: now + 300 });
}
