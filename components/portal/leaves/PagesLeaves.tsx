'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ConsoleBtn, ConsoleToolbar } from '@/components/console/ConsoleKit';
import { Field, LeafShell, LeafTable, inputClass } from '@/components/portal/leaves/LeafShell';
import { asList, dataOf, getJson, matchesQuery, sendJson, text } from '@/components/portal/leaves/leafHttp';
import { useProductLeaf } from '@/hooks/use-product-leaf';
import type { DeskContract } from '@/lib/portal/desk-contract';
import { ProviderStatusBanner, HonestMeter } from '@/components/portal/ProviderStatusBanner';
import { adapterConnected, asRecord } from '@/lib/portal/desks/compute-http';
import { useLeafGatewayConfirm, withGatewayOptions } from '@/components/portal/leaves/LeafGatewayConfirm';

const HONESTY = 'Projects store a git remote. Deployment state answers at /p/<name>/ on this deployment.';

export function PagesLeaves({ contract, leaf }: { contract: DeskContract; leaf: string }) {
  const state = useProductLeaf('/portal/cloud/pages', '/api/cloud/pages');
  const payload = dataOf(state.payload);
  const projects = asList(payload.projects);
  const backend = asRecord(payload.backend);
  const meters = asRecord(payload.meters);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [name, setName] = useState('');
  const [uploadFiles, setUploadFiles] = useState<FileList | null>(null);
  const [gitRepo, setGitRepo] = useState('');
  const [branch, setBranch] = useState('main');
  const [buildCommand, setBuildCommand] = useState('npm run build');
  const [outputDir, setOutputDir] = useState('.next');
  const [domain, setDomain] = useState('');
  const [deployments, setDeployments] = useState<Record<string, unknown>[]>([]);
  const [logs, setLogs] = useState<string[]>([]);
  const gateway = useLeafGatewayConfirm({ onSettled: () => state.load() });
  const [pendingFiles, setPendingFiles] = useState<Array<{ path: string; content: string; encoding: 'base64' }>>([]);

  const filtered = useMemo(
    () => projects.filter((row) => matchesQuery(`${text(row.name)} ${text(row.gitRepo)} ${text(row.domain)}`, search)),
    [projects, search],
  );
  const selected = filtered.find((row) => text(row.id) === selectedId) || filtered[0] || null;

  useEffect(() => {
    if (selected) void loadProject(text(selected.id));
    // Load deployments and stored settings for the selected project.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected ? text(selected.id) : '', state.loading]);

  async function loadProject(id: string) {
    const result = await getJson(`/api/cloud/pages?id=${encodeURIComponent(id)}`);
    if (!result.ok) {
      state.setError(result.error);
      return;
    }
    const next = dataOf(result.json);
    const project = next.project && typeof next.project === 'object' ? (next.project as Record<string, unknown>) : null;
    setDeployments(asList(next.deployments));
    setLogs(Array.isArray(next.logs) ? next.logs.map((item) => String(item)) : []);
    if (project) {
      setName(text(project.name));
      setGitRepo(text(project.gitRepo));
      setBranch(text(project.branch, 'main'));
      setBuildCommand(text(project.buildCommand, 'npm run build'));
      setOutputDir(text(project.outputDir, '.next'));
      setDomain(text(project.domain));
    }
  }

  async function createProject(tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string }) {
    state.setBusy(true);
    const result = await sendJson(
      '/api/cloud/pages',
      'POST',
      withGatewayOptions(
        {
          action: 'create',
          name: name.trim(),
          gitRepo: gitRepo.trim(),
          branch: branch.trim(),
          buildCommand: buildCommand.trim(),
          outputDir: outputDir.trim(),
          domain: domain.trim() || undefined,
        },
        tokens,
      ),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => createProject(next))) return;
    if (!result.ok || result.status === 202) {
      const message = result.error || 'The project is waiting for confirmation on this leaf.';
      state.setError(message);
      if (tokens) throw new Error(message);
      return;
    }
    state.setNotice(text(dataOf(result.json).message, 'Project recorded.'));
    await state.load();
  }

  async function updateProject(tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string }) {
    if (!selected) return;
    state.setBusy(true);
    const result = await sendJson(
      '/api/cloud/pages',
      'POST',
      withGatewayOptions(
        {
          action: 'update',
          id: text(selected.id),
          projectId: text(selected.id),
          branch: branch.trim(),
          buildCommand: buildCommand.trim(),
          outputDir: outputDir.trim(),
          domain: domain.trim() || null,
        },
        tokens,
      ),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => updateProject(next))) return;
    if (!result.ok || result.status === 202) {
      const message = result.error || 'The settings change is waiting for confirmation on this leaf.';
      state.setError(message);
      if (tokens) throw new Error(message);
      return;
    }
    state.setNotice(text(dataOf(result.json).message, 'Project settings saved.'));
    await state.load();
  }

  async function deploy(tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string }) {
    if (!selected) return;
    state.setBusy(true);
    const result = await sendJson(
      '/api/cloud/pages',
      'PUT',
      withGatewayOptions(
        {
          action: 'deploy',
          id: text(selected.id),
          projectId: text(selected.id),
        },
        tokens,
      ),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => deploy(next))) return;
    if (!result.ok || result.status === 202) {
      const message = result.error || 'The deploy is waiting for step-up on this leaf.';
      state.setError(message);
      if (tokens) throw new Error(message);
      return;
    }
    state.setNotice(text(dataOf(result.json).message, 'Deployment request recorded.'));
    await loadProject(text(selected.id));
    await state.load();
  }

  async function encodeUploadFiles(list: FileList) {
    const files: Array<{ path: string; content: string; encoding: 'base64' }> = [];
    for (const file of Array.from(list)) {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = '';
      bytes.forEach((value) => {
        binary += String.fromCharCode(value);
      });
      files.push({ path: file.name, content: btoa(binary), encoding: 'base64' });
    }
    return files;
  }

  async function publishFiles(
    tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string },
    files = pendingFiles,
  ) {
    if (!selected) return;
    const payloadFiles = files.length ? files : uploadFiles?.length ? await encodeUploadFiles(uploadFiles) : [];
    if (!payloadFiles.length) return;
    setPendingFiles(payloadFiles);
    state.setBusy(true);
    const result = await sendJson(
      '/api/cloud/pages',
      'POST',
      withGatewayOptions(
        {
          action: 'publish',
          id: text(selected.id),
          projectId: text(selected.id),
          files: payloadFiles,
        },
        tokens,
      ),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => publishFiles(next, payloadFiles))) return;
    if (!result.ok || result.status === 202) {
      const message = result.error || 'The file publish is waiting for step-up on this leaf.';
      state.setError(message);
      if (tokens) throw new Error(message);
      return;
    }
    state.setNotice(text(dataOf(result.json).message, 'Files stored on this deployment.'));
    setUploadFiles(null);
    setPendingFiles([]);
    await loadProject(text(selected.id));
    await state.load();
  }

  async function remove(tokens?: { confirmationToken?: string; stepUpAuthToken?: string; intentId?: string }) {
    if (!selected) return;
    state.setBusy(true);
    const result = await sendJson(
      `/api/cloud/pages?id=${encodeURIComponent(text(selected.id))}`,
      'DELETE',
      withGatewayOptions({}, tokens),
    );
    state.setBusy(false);
    if (gateway.capture(result.json, (next) => remove(next))) return;
    if (!result.ok || result.status === 202) {
      const message = result.error || 'The delete is waiting for staff approval on this leaf.';
      state.setError(message);
      if (tokens) throw new Error(message);
      return;
    }
    state.setNotice(text(dataOf(result.json).message, 'Project inventory deleted.'));
    await state.load();
  }

  return (
    <>
    {gateway.modal}
    <LeafShell
      contract={contract}
      leaf={leaf}
      live={state.live}
      loading={state.loading}
      refreshing={state.refreshing}
      hasData={state.hasData}
      error={state.error}
      notice={state.notice}
      honesty={HONESTY}
      metrics={[{ label: 'Projects', value: projects.length }]}
      onRefresh={() => void state.load()}
    >
      <ProviderStatusBanner
        connected={adapterConnected(backend)}
        provider="Pages builder"
        detail={text(backend.detail, 'Projects still record on this deployment when the builder is missing.')}
      />
      <div className="grid gap-2 sm:grid-cols-3">
        <HonestMeter label="Deploys today" value={meters.deploymentsToday as number | null} />
        <HonestMeter label="Avg build seconds" value={meters.avgBuildSeconds as number | null} />
        <HonestMeter label="Bandwidth" value={meters.bandwidthBytes as number | null} />
      </div>
      <ConsoleToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Filter projects" />

      {leaf === 'deployments' && !filtered.length ? (
        <p className="text-sm text-text-muted-v4">No Pages project is available to deploy. Create a project on Settings first.</p>
      ) : null}

      {leaf === 'deployments' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <select
              className={inputClass}
              value={selected ? text(selected.id) : ''}
              onChange={(event) => {
                setSelectedId(event.target.value);
                void loadProject(event.target.value);
              }}
            >
              {filtered.map((row) => (
                <option key={text(row.id)} value={text(row.id)}>
                  {text(row.name)}
                </option>
              ))}
            </select>
            <ConsoleBtn variant="primary" disabled={!selected || state.busy || gateway.busy} onClick={() => void deploy()}>
              {state.busy ? 'Requesting deploy…' : 'Request deploy'}
            </ConsoleBtn>
            <input type="file" multiple onChange={(event) => setUploadFiles(event.target.files)} />
            <ConsoleBtn variant="primary" disabled={!selected || state.busy || gateway.busy || !uploadFiles?.length} onClick={() => void publishFiles()}>
              {state.busy ? 'Publishing…' : 'Publish files'}
            </ConsoleBtn>
            {selected ? (
              <Link className="console-btn" href={`/p/${text(selected.name)}/`} target="_blank">
                Open /p/{text(selected.name)}/
              </Link>
            ) : null}
          </div>
          <LeafTable
            columns={['Deployment', 'Status', 'Commit', 'Created']}
            rows={deployments.map((row) => ({
              id: text(row.id),
              cells: [text(row.id), text(row.statusLabel, text(row.status)), text(row.commitHash, '—'), text(row.createdAt)],
            }))}
            emptyTitle="No deployments recorded"
            emptyHint="Request a deploy to store a deployment row."
          />
          {logs.length ? (
            <pre className="overflow-x-auto rounded border border-hairline p-3 text-xs">{logs.join('\n')}</pre>
          ) : (
            <p className="text-sm text-text-muted-v4">No stored build logs for this project.</p>
          )}
        </div>
      ) : null}

      {leaf === 'domains' ? (
        <div className="space-y-3">
          <LeafTable
            columns={['Project', 'Stored hostname', 'Published flag']}
            rows={filtered.map((row) => ({
              id: text(row.id),
              cells: [text(row.name), text(row.domain, '—'), row.domainPublished ? 'stored' : 'none'],
            }))}
            emptyTitle="No Pages projects"
            emptyHint="Create a project before attaching a hostname."
          />
          {selected ? (
            <div className="max-w-md space-y-2 rounded border border-hairline p-3">
              <Field label="Custom hostname">
                <input
                  className={inputClass}
                  value={domain}
                  onChange={(event) => setDomain(event.target.value)}
                  placeholder="www.example.com"
                />
              </Field>
              <ConsoleBtn variant="primary" disabled={state.busy || gateway.busy} onClick={() => void updateProject()}>
                {state.busy ? 'Saving hostname…' : 'Save hostname'}
              </ConsoleBtn>
              <p className="text-xs text-text-muted-v4">A stored hostname is inventory. Public DNS still follows nameserver delegation.</p>
            </div>
          ) : null}
        </div>
      ) : null}

      {leaf === 'settings' || leaf === 'overview' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <LeafTable
            columns={['Project', 'Repo', 'Branch', 'Status']}
            rows={filtered.map((row) => ({
              id: text(row.id),
              cells: [
                <button
                  key={text(row.id)}
                  type="button"
                  className="font-medium"
                  onClick={() => {
                    setSelectedId(text(row.id));
                    void loadProject(text(row.id));
                  }}
                >
                  {text(row.name)}
                </button>,
                text(row.gitRepo),
                text(row.branch),
                text(row.inventoryStatusLabel, text(row.status)),
              ],
            }))}
            emptyTitle="No Pages projects"
            emptyHint="Create a project with a HTTPS git remote."
          />
          <div className="space-y-2 rounded border border-hairline p-3">
            <Field label="Name">
              <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} />
            </Field>
            <Field label="Git repository">
              <input
                className={inputClass}
                value={gitRepo}
                onChange={(event) => setGitRepo(event.target.value)}
                placeholder="https://github.com/org/repo"
              />
            </Field>
            <Field label="Branch">
              <input className={inputClass} value={branch} onChange={(event) => setBranch(event.target.value)} />
            </Field>
            <Field label="Build command">
              <input className={inputClass} value={buildCommand} onChange={(event) => setBuildCommand(event.target.value)} />
            </Field>
            <Field label="Output directory">
              <input className={inputClass} value={outputDir} onChange={(event) => setOutputDir(event.target.value)} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <ConsoleBtn
                variant="primary"
                disabled={state.busy || gateway.busy || !name.trim() || !gitRepo.trim()}
                onClick={() => void createProject()}
              >
                {state.busy ? 'Creating…' : 'Create project'}
              </ConsoleBtn>
              <ConsoleBtn disabled={!selected || state.busy || gateway.busy} onClick={() => void updateProject()}>
                {state.busy ? 'Saving…' : 'Save settings'}
              </ConsoleBtn>
              <ConsoleBtn variant="danger" disabled={!selected || state.busy || gateway.busy} onClick={() => void remove()}>
                {state.busy ? 'Deleting…' : 'Delete'}
              </ConsoleBtn>
            </div>
          </div>
        </div>
      ) : null}
    </LeafShell>
    </>
  );
}
