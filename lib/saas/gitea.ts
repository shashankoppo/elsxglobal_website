import { createClient } from '@/lib/supabase/resilientClient';

export interface GiteaOrg {
  id: number;
  name: string;
  full_name: string;
  visibility: 'public' | 'private';
  repos: number;
}

export interface GiteaRepo {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  clone_url: string;
  size: number;
  stars: number;
}

export interface GiteaUser {
  id: number;
  login: string;
  email: string;
  avatar_url: string;
}

export class GiteaClient {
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
    const url = await this.getConfigValue('gitea_base_url', 'GITEA_BASE_URL');
    return (url || 'https://git.elsxglobal.com').replace(/\/+$/, '');
  }

  private async getAdminToken(): Promise<string | undefined> {
    return await this.getConfigValue('gitea_admin_token', 'GITEA_ADMIN_TOKEN');
  }

  private async fetchApi(path: string, options: RequestInit = {}): Promise<any> {
    const baseUrl = await this.getBaseUrl();
    const token = await this.getAdminToken();

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...((options.headers as Record<string, string>) || {}),
    };

    if (token) {
      headers['Authorization'] = `token ${token}`;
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
        throw new Error(`Gitea API error (${res.status}): ${errText}`);
      }

      const contentType = res.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        return await res.json();
      }
      return await res.text();
    } catch (err: any) {
      if (!token) {
        throw new Error('Gitea is not configured');
      }
      throw err instanceof Error ? err : new Error('Gitea is unavailable');
    }
  }

  async createUser(login: string, email: string, password?: string, fullName?: string): Promise<GiteaUser> {
    const defaultPassword = password || `Git_${Math.random().toString(36).slice(2, 12)}#Pwd`;
    const res = await this.fetchApi('/api/v1/admin/users', {
      method: 'POST',
      body: JSON.stringify({
        login_name: login,
        username: login,
        email,
        full_name: fullName || login,
        password: defaultPassword,
        must_change_password: false,
        send_notify: false,
      }),
    });

    if (!res?.id) throw new Error('Gitea did not create the user');
    return {
      id: res.id,
      login: res.login || login,
      email: res.email || email,
      avatar_url: res.avatar_url || `https://avatar.vercel.sh/${login}.svg`,
    };
  }

  async deleteUser(login: string): Promise<{ success: boolean; username: string }> {
    await this.fetchApi(`/api/v1/admin/users/${encodeURIComponent(login)}`, {
      method: 'DELETE',
    });
    return { success: true, username: login };
  }

  async createOrg(userId: string, orgName: string): Promise<GiteaOrg> {
    const res = await this.fetchApi('/api/v1/orgs', {
      method: 'POST',
      body: JSON.stringify({
        username: orgName,
        full_name: orgName,
        visibility: 'private',
        description: `VaultGit Organization for ${userId}`,
      }),
    });

    if (!res?.id) throw new Error('Gitea did not create the organization');
    return {
      id: res.id,
      name: res.username || orgName,
      full_name: res.full_name || orgName,
      visibility: res.visibility || 'private',
      repos: res.repo_count || 0,
    };
  }

  async createRepo(owner: string, name: string, isPrivate: boolean = true, description?: string): Promise<GiteaRepo> {
    const res = await this.fetchApi('/api/v1/user/repos', {
      method: 'POST',
      body: JSON.stringify({
        name,
        description: description || `Repository ${name} managed by VaultGit`,
        private: isPrivate,
        auto_init: true,
        default_branch: 'main',
      }),
    });

    if (!res?.id) throw new Error('Gitea did not create the repository');
    const baseUrl = await this.getBaseUrl();
    return {
      id: res.id,
      name: res.name || name,
      full_name: res.full_name || `${owner}/${name}`,
      private: res.private ?? isPrivate,
      clone_url: res.clone_url || `${baseUrl}/${owner}/${name}.git`,
      size: res.size || 0,
      stars: res.stars_count || 0,
    };
  }

  async listUserRepos(userId: string): Promise<GiteaRepo[]> {
    const res = await this.fetchApi(`/api/v1/users/${encodeURIComponent(userId)}/repos`);
    if (Array.isArray(res)) {
      return res.map((r: any) => ({
        id: r.id,
        name: r.name,
        full_name: r.full_name,
        private: !!r.private,
        clone_url: r.clone_url,
        size: r.size,
        stars: r.stars_count || 0,
      }));
    }

    if (res == null) throw new Error('Gitea is unavailable');
    return [];
  }

  async deleteRepo(owner: string, repo: string): Promise<void> {
    await this.fetchApi(`/api/v1/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, {
      method: 'DELETE',
    });
  }

  async getRepoStats(owner: string, repo: string): Promise<Record<string, any>> {
    const res = await this.fetchApi(`/api/v1/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`);
    if (!res) throw new Error('Gitea is unavailable');
    return res;
  }

  async forkRepo(owner: string, repo: string, newOwner?: string): Promise<GiteaRepo> {
    const res = await this.fetchApi(`/api/v1/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/forks`, {
      method: 'POST',
      body: JSON.stringify({
        organization: newOwner,
      }),
    });

    if (!res?.id) throw new Error('Gitea did not fork the repository');
    const baseUrl = await this.getBaseUrl();
    return {
      id: res.id,
      name: res.name || repo,
      full_name: res.full_name || `${newOwner || 'fork'}/${repo}`,
      private: res.private ?? true,
      clone_url: res.clone_url || `${baseUrl}/${newOwner || 'fork'}/${repo}.git`,
      size: res.size || 0,
      stars: 0,
    };
  }

  async generateToken(userId: string, name: string, scopes: string[] = ['all']): Promise<{ id: number; name: string; sha1: string; token: string }> {
    const res = await this.fetchApi(`/api/v1/users/${encodeURIComponent(userId)}/tokens`, {
      method: 'POST',
      body: JSON.stringify({
        name,
        scopes,
      }),
    });

    if (!res?.token) throw new Error('Gitea did not mint a token');
    return {
      id: res.id,
      name: res.name || name,
      sha1: res.sha1 || '',
      token: res.token,
    };
  }
}

export const gitea = new GiteaClient();
