import { createServiceClient } from '@/lib/supabase/server';
import { rememberPlatformControls } from '@/lib/platform/controlCache';

export type PlatformControls = {
  smtp_host: string;
  smtp_port: number;
  smtp_user: string;
  smtp_pass: string;
  smtp_from: string;
  smtp_sender_name: string;
  guacamole_public_url: string;
};

const EMPTY: PlatformControls = {
  smtp_host: '',
  smtp_port: 587,
  smtp_user: '',
  smtp_pass: '',
  smtp_from: '',
  smtp_sender_name: '',
  guacamole_public_url: '',
};

let cache: { at: number; value: PlatformControls } | null = null;

export function clearPlatformControlsCache(): void {
  cache = null;
}

export async function loadPlatformControls(): Promise<PlatformControls> {
  if (cache && Date.now() - cache.at < 15_000) return cache.value;
  try {
    const admin = createServiceClient();
    const { data } = await admin.from('platform_controls').select('*').eq('id', 1).maybeSingle();
    const value: PlatformControls = {
      smtp_host: String(data?.smtp_host || ''),
      smtp_port: Number(data?.smtp_port || 587) || 587,
      smtp_user: String(data?.smtp_user || ''),
      smtp_pass: String(data?.smtp_pass || ''),
      smtp_from: String(data?.smtp_from || ''),
      smtp_sender_name: String(data?.smtp_sender_name || ''),
      guacamole_public_url: String(data?.guacamole_public_url || ''),
    };
    cache = { at: Date.now(), value };
    rememberPlatformControls(value);
    return value;
  } catch {
    return cache?.value || EMPTY;
  }
}

export function maskPlatformControls(row: PlatformControls) {
  return {
    smtp_host: row.smtp_host,
    smtp_port: row.smtp_port,
    smtp_user: row.smtp_user,
    smtp_from: row.smtp_from,
    smtp_sender_name: row.smtp_sender_name,
    guacamole_public_url: row.guacamole_public_url,
    smtp_pass_configured: Boolean(row.smtp_pass),
  };
}
