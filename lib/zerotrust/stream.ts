/** Signed event streaming to a customer webhook. */

import crypto from 'crypto';
import { parseOrgConfig, type OrgConfig } from './config';
import { one, type ZtEventInput } from './db';
import { publicRequest, unseal } from './secrets';

const cache = new Map<string, { at: number; config: OrgConfig }>();

export function forgetStream(owner: string) {
  cache.delete(owner);
}

async function orgConfig(owner: string): Promise<OrgConfig> {
  const hit = cache.get(owner);
  if (hit && Date.now() - hit.at < 30_000) return hit.config;
  const row = await one('SELECT config FROM zt_settings WHERE user_id = $1', [owner]);
  const config = parseOrgConfig(row?.config);
  if (cache.size > 2000) cache.clear();
  cache.set(owner, { at: Date.now(), config });
  return config;
}

export async function deliverEvent(config: OrgConfig, event: Omit<ZtEventInput, 'userId'>): Promise<number> {
  const body = JSON.stringify({ source: 'vaulthost.zerotrust', at: new Date().toISOString(), ...event });
  const ts = String(Math.floor(Date.now() / 1000));
  const secret = unseal(config.webhookSecret) || '';
  const signature = crypto.createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex');
  const res = await publicRequest(config.webhookUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-vh-timestamp': ts, 'x-vh-signature': `sha256=${signature}` },
    body,
    timeoutMs: 5000,
  });
  return res.status;
}

export async function streamEvent(event: ZtEventInput): Promise<void> {
  const config = await orgConfig(event.userId);
  if (!config.webhookUrl || !config.webhookKinds.includes(event.kind)) return;
  const { userId: _owner, ...rest } = event;
  await deliverEvent(config, rest);
}
