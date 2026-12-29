import { createClient } from '@/lib/supabase/resilientClient';
import { CyberPanelAdapter } from '@/lib/provisioning/cyberpanel';
import { HestiaCPAdapter } from '@/lib/provisioning/hestiacp';

export async function provisionMailbox(
  domain: string,
  localPart: string,
  password?: string,
  forwardTo?: string,
  panelUser?: string
): Promise<{ success: boolean; error?: string }> {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !supabaseServiceKey) {
    return { success: false, error: 'Mail settings are not available' };
  }

  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);
  const { data: settings } = await supabaseAdmin
    .from('provisioning_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();
  const config = (settings || {}) as Record<string, unknown>;
  const providerId = String(config.default_shared_adapter || 'hestiacp');

  if (providerId === 'cyberpanel') {
    return new CyberPanelAdapter(config).createMailbox(domain, localPart, password);
  }
  if (providerId === 'hestiacp') {
    const user = panelUser || String(config.hestiacp_username || config.hestiacp_user || '');
    return new HestiaCPAdapter(config).createMailbox(user, domain, localPart, password, forwardTo);
  }
  return { success: false, error: `Mail adapter ${providerId} is not connected` };
}

export async function deleteMailbox(
  domain: string,
  localPart: string,
  panelUser?: string
): Promise<{ success: boolean; error?: string }> {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !supabaseServiceKey) {
    return { success: false, error: 'Mail settings are not available' };
  }
  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);
  const { data: settings } = await supabaseAdmin.from('provisioning_settings').select('*').eq('id', 1).maybeSingle();
  const config = (settings || {}) as Record<string, unknown>;
  const providerId = String(config.default_shared_adapter || 'hestiacp');
  if (providerId === 'cyberpanel') {
    return new CyberPanelAdapter(config).deleteMailbox(domain, localPart);
  }
  const user = panelUser || String(config.hestiacp_username || config.hestiacp_user || '');
  return new HestiaCPAdapter(config).deleteMailbox(user, domain, localPart);
}
