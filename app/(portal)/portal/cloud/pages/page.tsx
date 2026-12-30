'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, ExternalLink, Loader2, Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleStatStrip, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { ActionConfirmationModal } from '@/components/portal/ActionConfirmationModal';
import { ActionExecutionResult } from '@/lib/action-gateway/types';
import { CONTACT } from '@/lib/contact';
import { ProductConnect } from '@/components/console/ProductConnect';
import { useDeskSync } from '@/hooks/use-desk-sync';
import {
  sanitizeBranch,
  sanitizeBuildCommand,
  sanitizeDomain,
  sanitizeGitRepo,
  sanitizeOutputDir,
  sanitizeProjectName,
} from '@/lib/pages/inventory';

type DeploymentRow = {
  id: string;
  projectId: string;
  commitHash: string | null;
  status: string;
  statusLabel: string;
  createdAt: string;
  completedAt: string | null;
};

type ProjectRow = {
  id: string;
  name: string;
  gitRepo: string;
  branch: string;
  buildCommand: string | null;
  outputDir: string | null;
  domain: string | null;
  domainHref: string | null;
  domainPublished: boolean;
  status: string;
  inventoryStatusLabel: string;
  runtimeStatusLabel: string;
  latestDeployment: DeploymentRow | null;
  lastDeployAt: string | null;
  createdAt: string;
};

type Backend = {
  configured: boolean;
  reachable: boolean;
  loopback: boolean;
  fleet: boolean;
  title: string;
  detail: string;
};

type PendingMutation =
  | {
      action: 'create';
      name: string;
      gitRepo: string;
      branch: string;
      buildCommand: string;
      outputDir: string;
      domain: string | null;
      intentId: string;
    }
  | {
      action: 'update';
      projectId: string;
      branch: string;
      buildCommand: string;
      outputDir: string;
      domain: string | null;
      intentId: string;
    }
  | { action: 'deploy'; projectId: string; intentId: string }
  | { action: 'delete'; projectId: string; intentId: string };

function apiError(payload: unknown, fallback: string) {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string } };
  if (typeof body.error === 'string') return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}

function gatewayPayload(json: Record<string, unknown>): ActionExecutionResult | null {
  const data = (json.data || json) as ActionExecutionResult & { gateway?: ActionExecutionResult };
  if (data?.status && data.status !== 'executed') return data;
  if (data?.gateway?.status && data.gateway.status !== 'executed') return data.gateway;
  return null;
}

function formatWhen(value: string | null) {
  if (!value) return '—';
  return value.slice(0, 19).replace('T', ' ');
}

export default function PagesManagementPage() {
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [deployments, setDeployments] = useState<DeploymentRow[]>([]);
  const [deploymentsDetail, setDeploymentsDetail] = useState(
    'No deployment rows are stored for this project. The desk does not invent builds or preview URLs.',
  );
  const [logs, setLogs] = useState<string[]>([]);
  const [logsDetail, setLogsDetail] = useState('No build log is stored for this project.');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [backend, setBackend] = useState<Backend>({
    configured: false,
    reachable: false,
    loopback: false,
    fleet: false,
    title: 'Pages builder is not attached',
    detail: '',
  });
  const [meterDetail, setMeterDetail] = useState(
    'Deploy counts, build duration, bandwidth, and visitor analytics are not collected on this desk.',
  );
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [formError, setFormError] = useState('');
  const [newName, setNewName] = useState('');
  const [newGitRepo, setNewGitRepo] = useState('');
  const [newBranch, setNewBranch] = useState('main');
  const [newBuildCommand, setNewBuildCommand] = useState('npm run build');
  const [newOutputDir, setNewOutputDir] = useState('.next');
  const [newDomain, setNewDomain] = useState('');
  const [editBranch, setEditBranch] = useState('main');
  const [editBuildCommand, setEditBuildCommand] = useState('npm run build');
  const [editOutputDir, setEditOutputDir] = useState('.next');
  const [editDomain, setEditDomain] = useState('');
  const [gatewayOpen, setGatewayOpen] = useState(false);
  const [gatewayResult, setGatewayResult] = useState<ActionExecutionResult | null>(null);
  const [pending, setPending] = useState<PendingMutation | null>(null);

  const selected = projects.find((row) => row.id === selectedId) || null;

  const loadDesk = useCallback(async (keepId?: string | null) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/cloud/pages');
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setProjects([]);
        setSelectedId(null);
        setError(apiError(json, 'Pages projects could not be loaded.'));
        return;
      }
      const data = json.data || json;
      const list = Array.isArray(data.projects) ? data.projects : [];
      setProjects(list);
      setBackend({
        configured: Boolean(data.backend?.configured),
        reachable: Boolean(data.backend?.reachable),
        loopback: Boolean(data.backend?.loopback),
        fleet: false,
        title: data.backend?.title || 'Pages builder is not attached',
        detail: data.backend?.detail || '',
      });
      setMeterDetail(
        data.meters?.detail ||
          'Deploy counts, build duration, bandwidth, and visitor analytics are not collected on this desk.',
      );
      setSelectedId((prev) => {
        const wanted = keepId === undefined ? prev : keepId;
        if (wanted && list.some((row: ProjectRow) => row.id === wanted)) return wanted;
        return list[0]?.id || null;
      });
    } catch {
      setProjects([]);
      setSelectedId(null);
      setError('Pages projects could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/cloud/pages?id=${encodeURIComponent(id)}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(apiError(json, 'Project detail could not be loaded.'));
        return;
      }
      const data = json.data || json;
      if (data.project) {
        setProjects((prev) => prev.map((row) => (row.id === data.project.id ? { ...row, ...data.project } : row)));
        setEditBranch(data.project.branch || 'main');
        setEditBuildCommand(data.project.buildCommand || 'npm run build');
        setEditOutputDir(data.project.outputDir || '.next');
        setEditDomain(data.project.domain || '');
      }
      setDeployments(Array.isArray(data.deployments) ? data.deployments : []);
      setDeploymentsDetail(
        data.deploymentsMeta?.detail ||
          'No deployment rows are stored for this project. The desk does not invent builds or preview URLs.',
      );
      setLogs(Array.isArray(data.logs) ? data.logs : []);
      setLogsDetail(data.logsMeta?.detail || 'No build log is stored for this project.');
      if (data.backend) {
        setBackend({
          configured: Boolean(data.backend.configured),
          reachable: Boolean(data.backend.reachable),
          loopback: Boolean(data.backend.loopback),
          fleet: false,
          title: data.backend.title || 'Pages builder is not attached',
          detail: data.backend.detail || '',
        });
      }
    } catch {
      setError('Project detail could not be loaded.');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useDeskSync({
    path: '/portal/cloud/pages',
    onRemoteChange: () => {
      void loadDesk(selectedId);
    },
  });

  useEffect(() => {
    void loadDesk();
  }, [loadDesk]);

  useEffect(() => {
    if (!selectedId) {
      setDeployments([]);
      setLogs([]);
      return;
    }
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter((row) =>
      [row.name, row.gitRepo, row.domain || '', row.inventoryStatusLabel, row.runtimeStatusLabel].some((value) =>
        String(value).toLowerCase().includes(q),
      ),
    );
  }, [projects, search]);

  const copyText = async (id: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  };

  const mutate = async (
    payload: Record<string, unknown>,
    confirmationToken?: string,
    stepUpAuthToken?: string,
    intentId?: string,
  ) => {
    setBusy(true);
    setError('');
    try {
      const method = payload.action === 'deploy' ? 'PUT' : 'POST';
      const res = await fetch('/api/cloud/pages', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          options:
            confirmationToken || stepUpAuthToken || intentId
              ? { confirmationToken, stepUpAuthToken, intentId }
              : undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 402) {
        setError(apiError(json, 'Purchase a VaultPages plan before creating or deploying a project.'));
        return false;
      }
      const pendingGateway = gatewayPayload(json);
      if (pendingGateway) {
        setGatewayResult(pendingGateway);
        setGatewayOpen(true);
        return { pending: true as const, intentId: pendingGateway.intentId };
      }
      if (!res.ok || json.success === false) {
        setError(apiError(json, 'The Pages change was not saved.'));
        return false;
      }
      return json.data || json;
    } catch {
      setError('The Pages change was not saved.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const createProject = async (confirmationToken?: string, stepUpAuthToken?: string, intentId?: string) => {
    setFormError('');
    const name = sanitizeProjectName(newName);
    const gitRepo = sanitizeGitRepo(newGitRepo);
    const branch = sanitizeBranch(newBranch);
    const buildCommand = sanitizeBuildCommand(newBuildCommand);
    const outputDir = sanitizeOutputDir(newOutputDir);
    const domain = sanitizeDomain(newDomain);
    if (!name) {
      setFormError('Name must be 2–63 characters of letters, numbers, or hyphen.');
      return;
    }
    if (!gitRepo) {
      setFormError('Enter a HTTPS git URL with owner and repository name.');
      return;
    }
    if (!branch) {
      setFormError('Branch must be a plain git ref.');
      return;
    }
    if (!buildCommand) {
      setFormError('Build command must be a single line up to 200 characters.');
      return;
    }
    if (!outputDir) {
      setFormError('Output directory must be a relative path without parent segments.');
      return;
    }
    if (domain === undefined) {
      setFormError('Custom hostname must be a domain name without a path.');
      return;
    }
    const result = await mutate(
      { action: 'create', name, gitRepo, branch, buildCommand, outputDir, domain },
      confirmationToken,
      stepUpAuthToken,
      intentId,
    );
    if (result && typeof result === 'object' && 'pending' in result) {
      setPending({
        action: 'create',
        name,
        gitRepo,
        branch,
        buildCommand,
        outputDir,
        domain,
        intentId: String(result.intentId || ''),
      });
      return;
    }
    if (!result) {
      setFormError('The project was not created. Check the name, repository, and plan on this account.');
      return;
    }
    const data = result as { project?: ProjectRow; message?: string };
    setShowCreate(false);
    setNewName('');
    setNewGitRepo('');
    setNewBranch('main');
    setNewBuildCommand('npm run build');
    setNewOutputDir('.next');
    setNewDomain('');
    setNotice(data.message || `Project ${name} saved to inventory. It is not deployed.`);
    await loadDesk(data.project?.id || selectedId);
  };

  const saveProject = async (confirmationToken?: string, stepUpAuthToken?: string, intentId?: string) => {
    if (!selected) return;
    const branch = sanitizeBranch(editBranch);
    const buildCommand = sanitizeBuildCommand(editBuildCommand);
    const outputDir = sanitizeOutputDir(editOutputDir);
    const domain = sanitizeDomain(editDomain);
    if (!branch || !buildCommand || !outputDir || domain === undefined) {
      setError('Check branch, build command, output directory, and hostname.');
      return;
    }
    const result = await mutate(
      { action: 'update', projectId: selected.id, branch, buildCommand, outputDir, domain },
      confirmationToken,
      stepUpAuthToken,
      intentId,
    );
    if (result && typeof result === 'object' && 'pending' in result) {
      setPending({
        action: 'update',
        projectId: selected.id,
        branch,
        buildCommand,
        outputDir,
        domain,
        intentId: String(result.intentId || ''),
      });
      return;
    }
    if (!result) return;
    const data = result as { message?: string };
    setNotice(data.message || 'Inventory settings saved. A stored hostname is not a published site.');
    await loadDesk(selected.id);
  };

  const requestDeploy = async (confirmationToken?: string, stepUpAuthToken?: string, intentId?: string) => {
    if (!selected) return;
    const result = await mutate(
      { action: 'deploy', projectId: selected.id },
      confirmationToken,
      stepUpAuthToken,
      intentId,
    );
    if (result && typeof result === 'object' && 'pending' in result) {
      setPending({ action: 'deploy', projectId: selected.id, intentId: String(result.intentId || '') });
      return;
    }
    if (!result) return;
    const data = result as { message?: string };
    setNotice(data.message || 'Deploy request recorded. No preview URL was issued.');
    await loadDesk(selected.id);
  };

  const deleteProject = async (confirmationToken?: string, stepUpAuthToken?: string, intentId?: string) => {
    if (!selected) return;
    if (
      !confirmationToken &&
      !stepUpAuthToken &&
      !window.confirm(`Delete Pages project ${selected.name} from this account inventory?`)
    ) {
      return;
    }
    const result = await mutate(
      { action: 'delete', projectId: selected.id },
      confirmationToken,
      stepUpAuthToken,
      intentId,
    );
    if (result && typeof result === 'object' && 'pending' in result) {
      setPending({ action: 'delete', projectId: selected.id, intentId: String(result.intentId || '') });
      return;
    }
    if (!result) return;
    setNotice(`Deleted ${selected.name} from inventory.`);
    setSelectedId(null);
    await loadDesk(null);
  };

  const confirmPending = async (token: string, kind: 'tier1' | 'tier2') => {
    if (!pending) return;
    const intentId = pending.intentId || gatewayResult?.intentId;
    const confirmationToken = kind === 'tier1' ? token : undefined;
    const stepUpAuthToken = kind === 'tier2' ? token : undefined;
    if (pending.action === 'create') {
      setNewName(pending.name);
      setNewGitRepo(pending.gitRepo);
      setNewBranch(pending.branch);
      setNewBuildCommand(pending.buildCommand);
      setNewOutputDir(pending.outputDir);
      setNewDomain(pending.domain || '');
      await createProject(confirmationToken, stepUpAuthToken, intentId);
    }
    if (pending.action === 'update') await saveProject(confirmationToken, stepUpAuthToken, intentId);
    if (pending.action === 'deploy') await requestDeploy(confirmationToken, stepUpAuthToken, intentId);
    if (pending.action === 'delete') await deleteProject(confirmationToken, stepUpAuthToken, intentId);
    setPending(null);
    setGatewayOpen(false);
  };

  const recorded = projects.filter((row) => row.status !== 'error').length;
  const withHostname = projects.filter((row) => row.domainPublished).length;

  return (
    <div className="space-y-5">
      <ConsolePageHeader
        title="Pages"
        description="Store git-backed projects. Deployment answers at /p/<name>/ on this deployment."
        breadcrumbs={[
          { href: '/portal/cloud', label: 'Cloud' },
          { label: 'Pages' },
        ]}
        actions={
          <>
            <ConsoleBtn onClick={() => void loadDesk(selectedId)} disabled={loading || busy}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </ConsoleBtn>
            <ConsoleBtn
              variant="primary"
              onClick={() => {
                setFormError('');
                setShowCreate(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" /> Create project
            </ConsoleBtn>
          </>
        }
      />

      <ProductConnect product="pages" resource={selected?.name} />

      <ConsoleStatStrip
        items={[
          { label: 'Projects', value: projects.length },
          { label: 'Recorded', value: recorded },
          { label: 'Stored hostnames', value: withHostname },
          { label: 'Deployments today', value: 'Not metered' },
        ]}
      />

      <div className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-1">
        <p className="text-xs font-semibold text-text-primary-v4">{backend.title}</p>
        <p className="text-[11px] text-text-secondary-v4 leading-relaxed">{backend.detail}</p>
        <p className="text-[11px] text-text-muted-v4">{meterDetail}</p>
        <p className="text-[11px] text-text-muted-v4">
          Help:{' '}
          <a className="text-signal" href={`mailto:${CONTACT.email.support}`}>
            {CONTACT.email.support}
          </a>
        </p>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">{error}</div>
      ) : null}
      {notice ? (
        <div className="rounded-xl border border-signal/30 bg-signal/10 px-4 py-3 text-xs text-text-primary-v4">{notice}</div>
      ) : null}

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-text-muted-v4 py-10 justify-center">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading Pages projects
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 space-y-3">
            <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Search projects or hostnames" />
            {filtered.length === 0 ? (
              <ConsoleEmpty
                title={projects.length === 0 ? 'No Pages projects on this account' : 'No matching projects'}
                hint="Create a project to store a git remote and optional hostname. This does not publish a CDN site."
              />
            ) : (
              <div className="space-y-2">
                {filtered.map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => setSelectedId(row.id)}
                    className={`w-full text-left p-3 rounded-xl border ${
                      selectedId === row.id ? 'border-signal bg-signal/5' : 'border-hairline bg-ink-surface'
                    }`}
                  >
                    <p className="text-sm font-semibold font-mono truncate text-text-primary-v4">{row.name}</p>
                    <p className="text-[11px] text-text-muted-v4 mt-0.5 truncate">{row.gitRepo || 'No git remote stored'}</p>
                    <p className="text-[11px] text-text-secondary-v4 mt-1">{row.inventoryStatusLabel}</p>
                    <p className="text-[11px] text-amber-300 mt-0.5">{row.runtimeStatusLabel}</p>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-8 space-y-3">
            {!selected ? (
              <ConsoleEmpty
                title="Select a project"
                hint="Choose a project to inspect stored settings, deployment rows, and logs."
              />
            ) : (
              <>
                <div className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold font-mono text-text-primary-v4">{selected.name}</h2>
                      <p className="text-[11px] text-text-muted-v4 mt-1">
                        {selected.inventoryStatusLabel} · {selected.runtimeStatusLabel}
                        {selected.createdAt ? ` · recorded ${formatWhen(selected.createdAt)}` : ''}
                      </p>
                      <p className="text-[11px] text-text-secondary-v4 mt-1 break-all">
                        Git: {selected.gitRepo || '—'} · branch {selected.branch}
                      </p>
                      {selected.domainPublished && selected.domainHref ? (
                        <a
                          href={selected.domainHref}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-signal mt-1"
                        >
                          Stored hostname {selected.domain}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <p className="text-[11px] text-text-muted-v4 mt-1">No custom hostname is stored. Deployment state is at /p/{selected.name}/.</p>
                      )}
                      <a
                        href={`/p/${encodeURIComponent(selected.name)}/`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-signal mt-1"
                      >
                        Open /p/{selected.name}/
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <ConsoleBtn onClick={() => void copyText('name', selected.name)}>
                        <Copy className="h-3.5 w-3.5" /> {copied === 'name' ? 'Copied name' : 'Copy name'}
                      </ConsoleBtn>
                      <ConsoleBtn onClick={() => void requestDeploy()} disabled={busy}>
                        Record deploy request
                      </ConsoleBtn>
                      <ConsoleBtn variant="danger" onClick={() => void deleteProject()} disabled={busy}>
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </ConsoleBtn>
                    </div>
                  </div>

                  {detailLoading ? (
                    <div className="flex items-center gap-2 text-xs text-text-muted-v4 py-4">
                      <Loader2 className="h-4 w-4 animate-spin" /> Loading project
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <label className="block text-xs text-text-primary-v4">
                        Branch
                        <input
                          value={editBranch}
                          onChange={(e) => setEditBranch(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-hairline bg-ink-surface-2 px-3 py-2 text-xs font-mono"
                        />
                      </label>
                      <label className="block text-xs text-text-primary-v4">
                        Output directory
                        <input
                          value={editOutputDir}
                          onChange={(e) => setEditOutputDir(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-hairline bg-ink-surface-2 px-3 py-2 text-xs font-mono"
                        />
                      </label>
                      <label className="block text-xs text-text-primary-v4 md:col-span-2">
                        Build command
                        <input
                          value={editBuildCommand}
                          onChange={(e) => setEditBuildCommand(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-hairline bg-ink-surface-2 px-3 py-2 text-xs font-mono"
                        />
                      </label>
                      <label className="block text-xs text-text-primary-v4 md:col-span-2">
                        Stored hostname (optional)
                        <input
                          value={editDomain}
                          onChange={(e) => setEditDomain(e.target.value)}
                          placeholder="app.example.com"
                          className="mt-1 w-full rounded-xl border border-hairline bg-ink-surface-2 px-3 py-2 text-xs font-mono"
                        />
                      </label>
                      <div className="md:col-span-2">
                        <ConsoleBtn variant="primary" onClick={() => void saveProject()} disabled={busy}>
                          <Save className="h-3.5 w-3.5" /> Save inventory
                        </ConsoleBtn>
                      </div>
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-2">
                  <p className="text-xs font-semibold text-text-primary-v4">Stored deployments</p>
                  <p className="text-[11px] text-text-muted-v4">{deploymentsDetail}</p>
                  {deployments.length === 0 ? (
                    <ConsoleEmpty
                      title="No deployment rows"
                      hint="The list stays empty until this account has stored deployment records."
                    />
                  ) : (
                    <div className="space-y-2">
                      {deployments.map((row) => (
                        <div key={row.id} className="rounded-lg border border-hairline px-3 py-2">
                          <p className="text-[11px] font-mono text-text-primary-v4">{row.statusLabel}</p>
                          <p className="text-[11px] text-text-muted-v4 mt-0.5">
                            {formatWhen(row.createdAt)}
                            {row.commitHash ? ` · ${row.commitHash}` : ' · no commit stored'}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-hairline bg-ink-surface p-4 space-y-2">
                  <p className="text-xs font-semibold text-text-primary-v4">Stored logs</p>
                  <p className="text-[11px] text-text-muted-v4">{logsDetail}</p>
                  {logs.length === 0 ? (
                    <ConsoleEmpty title="No stored logs" hint="This desk does not invent build output." />
                  ) : (
                    <div className="space-y-1 font-mono text-[11px] text-text-secondary-v4">
                      {logs.map((line, index) => (
                        <p key={`${index}-${line.slice(0, 24)}`}>{line}</p>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {showCreate ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-hairline bg-ink-surface p-5 space-y-3">
            <h3 className="text-sm font-semibold text-text-primary-v4">Create Pages inventory</h3>
            <p className="text-[11px] text-text-secondary-v4">
              Saves a name, git remote, and optional hostname for this account. It does not start a build or issue a preview URL.
            </p>
            <label className="block text-xs text-text-primary-v4">
              Name
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-hairline bg-ink-surface-2 px-3 py-2 text-xs font-mono"
                placeholder="storefront"
              />
            </label>
            <label className="block text-xs text-text-primary-v4">
              Git repository (HTTPS)
              <input
                value={newGitRepo}
                onChange={(e) => setNewGitRepo(e.target.value)}
                className="mt-1 w-full rounded-xl border border-hairline bg-ink-surface-2 px-3 py-2 text-xs font-mono"
                placeholder="https://github.com/organization/repo"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs text-text-primary-v4">
                Branch
                <input
                  value={newBranch}
                  onChange={(e) => setNewBranch(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-hairline bg-ink-surface-2 px-3 py-2 text-xs font-mono"
                />
              </label>
              <label className="block text-xs text-text-primary-v4">
                Output directory
                <input
                  value={newOutputDir}
                  onChange={(e) => setNewOutputDir(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-hairline bg-ink-surface-2 px-3 py-2 text-xs font-mono"
                />
              </label>
            </div>
            <label className="block text-xs text-text-primary-v4">
              Build command
              <input
                value={newBuildCommand}
                onChange={(e) => setNewBuildCommand(e.target.value)}
                className="mt-1 w-full rounded-xl border border-hairline bg-ink-surface-2 px-3 py-2 text-xs font-mono"
              />
            </label>
            <label className="block text-xs text-text-primary-v4">
              Custom hostname (optional)
              <input
                value={newDomain}
                onChange={(e) => setNewDomain(e.target.value)}
                className="mt-1 w-full rounded-xl border border-hairline bg-ink-surface-2 px-3 py-2 text-xs font-mono"
                placeholder="app.example.com"
              />
            </label>
            {formError ? <p className="text-[11px] text-red-300">{formError}</p> : null}
            <div className="flex justify-end gap-2">
              <ConsoleBtn onClick={() => setShowCreate(false)}>Cancel</ConsoleBtn>
              <ConsoleBtn variant="primary" onClick={() => void createProject()} disabled={busy}>
                Save inventory
              </ConsoleBtn>
            </div>
          </div>
        </div>
      ) : null}

      <ActionConfirmationModal
        isOpen={gatewayOpen}
        result={gatewayResult}
        onClose={() => {
          setGatewayOpen(false);
          setPending(null);
        }}
        onConfirmTier1={(token) => confirmPending(token, 'tier1')}
        onVerifyTier2={(token) => confirmPending(token, 'tier2')}
      />
    </div>
  );
}
