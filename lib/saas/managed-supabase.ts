import { createClient } from '@/lib/supabase/resilientClient';

export interface ManagedProject {
  id: string;
  userId: string;
  name: string;
  region: string;
  status: 'active_healthy' | 'coming_up' | 'paused' | 'removed';
  dbHost: string;
  dbPort: number;
  dbName: string;
  apiUrl: string;
  anonKey: string;
  plan: 'free' | 'pro' | 'team' | 'enterprise';
  createdAt: string;
}

export interface SupabaseApiKey {
  name: string;
  api_key: string;
}

export class ManagedSupabaseClient {
  private config: Record<string, any>;
  private configLoaded: boolean = false;

  constructor(config?: Record<string, any>) {
    this.config = config ? { ...config } : {};
  }

  private async getConfigValue(key: string, envVar?: string): Promise<string | undefined> {
    if (this.config[key] !== undefined && this.config[key] !== '') {
      return String(this.config[key]);
    }

    if (!this.configLoaded) {
      try {
        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
        const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        if (supabaseUrl && supabaseServiceKey) {
          const supabase = createClient(supabaseUrl, supabaseServiceKey);
          const { data } = await supabase.from('provisioning_settings').select('*').eq('id', 1).single();
          if (data) {
            this.config = { ...data, ...this.config };
          }
        }
      } catch {}
      this.configLoaded = true;
    }

    if (this.config[key] !== undefined && this.config[key] !== '') {
      return String(this.config[key]);
    }

    if (envVar && process.env[envVar]) {
      return process.env[envVar];
    }

    return undefined;
  }

  private async getBaseUrl(): Promise<string> {
    const url = await this.getConfigValue('supabase_management_url', 'SUPABASE_MANAGEMENT_URL');
    return (url || 'https://api.supabase.com/v1').replace(/\/+$/, '');
  }

  private async getAccessToken(): Promise<string | undefined> {
    return await this.getConfigValue('supabase_access_token', 'SUPABASE_ACCESS_TOKEN');
  }

  private async fetchApi(path: string, options: RequestInit = {}): Promise<any> {
    const baseUrl = await this.getBaseUrl();
    const token = await this.getAccessToken();

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...((options.headers as Record<string, string>) || {}),
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const url = `${baseUrl}${cleanPath}`;

    try {
      const res = await fetch(url, {
        ...options,
        headers,
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Supabase Management API error (${res.status}): ${errText}`);
      }

      const contentType = res.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        return await res.json();
      }
      return await res.text();
    } catch (err: any) {
      throw err;
    }
  }

  async createProject(
    userId: string,
    name: string,
    region: string = 'ap-south-1',
    dbPassword?: string,
    plan: 'free' | 'pro' | 'team' | 'enterprise' = 'free'
  ): Promise<ManagedProject> {
    const password = dbPassword || `Vh_${Math.random().toString(36).slice(2, 12)}#Db`;
    const response = await this.fetchApi('/projects', {
      method: 'POST',
      body: JSON.stringify({
        name,
        organization_id: 'vaulthost-org',
        db_pass: password,
        region,
        plan,
        tags: [`user:${userId}`, 'managed:vaulthost'],
      }),
    });

    const projectId = response?.id || response?.ref;
    if (!projectId) {
      throw new Error('PROVIDER_NO_PROJECT');
    }
    const healthy = response?.status === 'ACTIVE_HEALTHY' || response?.status === 'active_healthy';
    return {
      id: String(projectId),
      userId,
      name,
      region: response?.region || region,
      status: healthy ? 'active_healthy' : 'coming_up',
      dbHost: response?.db_host || '',
      dbPort: Number(response?.db_port) || 5432,
      dbName: response?.db_name || '',
      apiUrl: response?.endpoint || '',
      anonKey: response?.anon_key || '',
      plan,
      createdAt: response?.created_at || new Date().toISOString(),
    };
  }

  async deleteProject(projectRef: string): Promise<{ success: boolean; projectRef: string }> {
    await this.fetchApi(`/projects/${projectRef}`, {
      method: 'DELETE',
    });
    return { success: true, projectRef };
  }

  async listProjects(userId: string): Promise<ManagedProject[]> {
    const response = await this.fetchApi('/projects');
    if (Array.isArray(response)) {
      const filtered = response.filter((p: any) => {
        const tags = Array.isArray(p.tags) ? p.tags : [];
        return tags.includes(`user:${userId}`) || tags.includes(userId);
      });

      return filtered
        .filter((p: any) => p?.id || p?.ref)
        .map((p: any) => ({
          id: String(p.id || p.ref),
          userId,
          name: p.name || '',
          region: p.region || '',
          status: p.status === 'ACTIVE_HEALTHY' || p.status === 'active_healthy' ? 'active_healthy' : 'coming_up',
          dbHost: p.db_host || '',
          dbPort: Number(p.db_port) || 5432,
          dbName: p.db_name || '',
          apiUrl: p.endpoint || '',
          anonKey: p.anon_key || '',
          plan: (p.plan as ManagedProject['plan']) || 'pro',
          createdAt: p.created_at || '',
        }));
    }

    return [];
  }

  async pauseProject(projectRef: string): Promise<{ success: boolean; status: string }> {
    await this.fetchApi(`/projects/${projectRef}/pause`, {
      method: 'POST',
    });
    return { success: true, status: 'paused' };
  }

  async restoreProject(projectRef: string): Promise<{ success: boolean; status: string }> {
    await this.fetchApi(`/projects/${projectRef}/restore`, {
      method: 'POST',
    });
    return { success: true, status: 'active_healthy' };
  }

  async getProjectKeys(projectRef: string): Promise<SupabaseApiKey[]> {
    const response = await this.fetchApi(`/projects/${projectRef}/api-keys`);
    if (Array.isArray(response)) {
      return response;
    }
    return [];
  }

  async runMigration(projectRef: string, sql: string): Promise<{ success: boolean; result?: any }> {
    const response = await this.fetchApi(`/projects/${projectRef}/database/query`, {
      method: 'POST',
      body: JSON.stringify({ query: sql }),
    });
    return { success: true, result: response || { executed: true, rows: [] } };
  }

  async getMetrics(projectRef: string): Promise<Record<string, any>> {
    const response = await this.fetchApi(`/projects/${projectRef}/database/stats`);
    if (response && typeof response === 'object') {
      return response;
    }
    return { projectRef, published: false };
  }
}

export const managedSupabase = new ManagedSupabaseClient();
