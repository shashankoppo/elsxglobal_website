import type { SupabaseClient } from '@supabase/supabase-js';
import { APP_REGISTRY, getAppDefinition } from '@/lib/apps/registry';
import type { PlatformAppState } from '@/lib/apps/types';

/** Sync registry → platform_apps (idempotent). Never overwrite enabled toggles. */
export async function syncPlatformApps(admin: SupabaseClient): Promise<{ upserted: number }> {
  let upserted = 0;
  for (const app of APP_REGISTRY) {
    const { data: existing } = await admin
      .from('platform_apps')
      .select('id')
      .eq('id', app.id)
      .maybeSingle();
    if (existing) {
      await admin
        .from('platform_apps')
        .update({ name: app.name, maturity: app.maturity, updated_at: new Date().toISOString() })
        .eq('id', app.id);
      continue;
    }
    const { error } = await admin.from('platform_apps').insert({
      id: app.id,
      name: app.name,
      enabled: app.defaultEnabled,
      maturity: app.maturity,
    });
    if (!error) upserted += 1;
  }
  return { upserted };
}

export async function isAppEnabled(admin: SupabaseClient, appId: string): Promise<boolean> {
  const def = getAppDefinition(appId);
  if (!def) return false;
  try {
    const { data } = await admin
      .from('platform_apps')
      .select('enabled')
      .eq('id', appId)
      .maybeSingle();
    if (!data) return def.defaultEnabled;
    return Boolean(data.enabled);
  } catch {
    return def.defaultEnabled;
  }
}

export async function listAppStates(admin: SupabaseClient): Promise<PlatformAppState[]> {
  const { data: rows } = await admin.from('platform_apps').select('id, enabled').limit(200);
  const enabledMap = new Map((rows || []).map((r) => [String(r.id), Boolean(r.enabled)]));
  return APP_REGISTRY.map((def) => ({
    ...def,
    enabled: enabledMap.has(def.id) ? Boolean(enabledMap.get(def.id)) : def.defaultEnabled,
  }));
}

export async function setAppEnabled(
  admin: SupabaseClient,
  appId: string,
  enabled: boolean
): Promise<PlatformAppState | null> {
  const def = getAppDefinition(appId);
  if (!def) return null;
  const { error } = await admin.from('platform_apps').upsert({
    id: appId,
    name: def.name,
    enabled,
    maturity: def.maturity,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
  return { ...def, enabled };
}

/** Portal nav items for enabled apps, optional persona filter. */
export async function getEnabledPortalNav(
  admin: SupabaseClient,
  persona?: string
): Promise<Array<{ href: string; label: string; appId: string }>> {
  const states = await listAppStates(admin);
  const out: Array<{ href: string; label: string; appId: string }> = [];
  for (const app of states) {
    if (!app.enabled || !app.portalNav) continue;
    for (const item of app.portalNav) {
      if (
        persona &&
        item.persona &&
        item.persona !== 'all' &&
        item.persona !== persona
      ) {
        continue;
      }
      out.push({ href: item.href, label: item.label, appId: app.id });
    }
  }
  return out;
}
