import { access, constants, mkdir, readFile, rm, writeFile } from 'fs/promises';
import path from 'path';
import { getStoredObject, putStoredObject } from '@/lib/storage/objectStore';
import { sanitizeObjectKey } from '@/lib/storage/objectKeys';

export const PAGES_ASSET_BUCKET = 'pages';
export const MAX_PAGES_ASSET_FILES = 120;
export const MAX_PAGES_ASSET_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_PAGES_ASSET_TOTAL_BYTES = 10 * 1024 * 1024;
export const PAGES_STATUS_SEGMENT = '__status';

export type PagesAssetFile = {
  path: string;
  body: Buffer;
};

export type PagesAssetManifest = {
  deploymentId: string;
  files: string[];
  updatedAt: string;
};

type StorageLike = {
  storage: {
    from: (bucket: string) => {
      upload: (
        path: string,
        body: Buffer,
        opts?: { contentType?: string; upsert?: boolean },
      ) => Promise<{ error: { message: string } | null }>;
      download: (path: string) => Promise<{ data: Blob | null; error: { message: string } | null }>;
      remove: (paths: string[]) => Promise<{ error: { message: string } | null }>;
    };
  };
};

const CONTENT_TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  htm: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  json: 'application/json; charset=utf-8',
  map: 'application/json; charset=utf-8',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  ico: 'image/x-icon',
  txt: 'text/plain; charset=utf-8',
  xml: 'application/xml; charset=utf-8',
  pdf: 'application/pdf',
  wasm: 'application/wasm',
  woff: 'font/woff',
  woff2: 'font/woff2',
  ttf: 'font/ttf',
  otf: 'font/otf',
  eot: 'application/vnd.ms-fontobject',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
};

let resolvedRoot: string | null = null;

export function pagesAssetContentType(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase() || '';
  return CONTENT_TYPES[ext] || 'application/octet-stream';
}

export function sanitizePagesAssetPath(raw: unknown): string | null {
  const key = sanitizeObjectKey(String(raw || ''));
  if (!key) return null;
  if (key === PAGES_STATUS_SEGMENT || key.startsWith(`${PAGES_STATUS_SEGMENT}/`)) return null;
  if (key.split('/').some((part) => part === '.' || part.startsWith('.'))) return null;
  return key;
}

export function parsePagesAssetPayload(raw: unknown): { ok: true; files: PagesAssetFile[] } | { ok: false; message: string } {
  if (raw == null) return { ok: true, files: [] };
  if (!Array.isArray(raw)) return { ok: false, message: 'files must be an array of path and content entries.' };
  if (raw.length === 0) return { ok: true, files: [] };
  if (raw.length > MAX_PAGES_ASSET_FILES) {
    return { ok: false, message: `A deploy can store at most ${MAX_PAGES_ASSET_FILES} files.` };
  }

  const files: PagesAssetFile[] = [];
  const seen = new Set<string>();
  let total = 0;

  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      return { ok: false, message: 'Each file needs a path and content.' };
    }
    const row = item as Record<string, unknown>;
    const filePath = sanitizePagesAssetPath(row.path || row.name);
    if (!filePath) return { ok: false, message: 'Each file path must be a relative asset path without parent segments.' };
    if (seen.has(filePath)) return { ok: false, message: `Duplicate file path: ${filePath}` };
    seen.add(filePath);

    const encoding = String(row.encoding || 'utf8').toLowerCase();
    const content = row.content ?? row.body ?? row.data;
    if (content == null) return { ok: false, message: `File ${filePath} is missing content.` };
    let body: Buffer;
    if (encoding === 'base64') {
      try {
        body = Buffer.from(String(content), 'base64');
      } catch {
        return { ok: false, message: `File ${filePath} is not valid base64.` };
      }
    } else if (encoding === 'utf8' || encoding === 'utf-8' || encoding === 'text') {
      body = Buffer.from(String(content), 'utf8');
    } else {
      return { ok: false, message: `File ${filePath} encoding must be utf8 or base64.` };
    }
    if (body.length === 0) return { ok: false, message: `File ${filePath} is empty.` };
    if (body.length > MAX_PAGES_ASSET_FILE_BYTES) {
      return { ok: false, message: `File ${filePath} is larger than the per-file limit.` };
    }
    total += body.length;
    if (total > MAX_PAGES_ASSET_TOTAL_BYTES) {
      return { ok: false, message: 'The uploaded site is larger than the stored-asset limit.' };
    }
    files.push({ path: filePath, body });
  }

  if (!files.some((file) => file.path === 'index.html' || file.path.endsWith('/index.html'))) {
    return { ok: false, message: 'Stored assets must include index.html.' };
  }
  return { ok: true, files };
}

export async function filesFromFormData(form: FormData): Promise<{ ok: true; files: PagesAssetFile[] } | { ok: false; message: string }> {
  const entries: Array<Record<string, unknown>> = [];
  for (const [key, value] of form.entries()) {
    if (!(value instanceof File)) continue;
    if (key !== 'file' && key !== 'files' && !key.startsWith('file')) continue;
    const relative = sanitizePagesAssetPath(
      (value as File & { webkitRelativePath?: string }).webkitRelativePath || value.name,
    );
    if (!relative) return { ok: false, message: 'Each uploaded file needs a relative path without parent segments.' };
    const body = Buffer.from(await value.arrayBuffer());
    entries.push({ path: relative, content: body.toString('base64'), encoding: 'base64' });
  }
  return parsePagesAssetPayload(entries);
}

export async function pagesAssetRoot(): Promise<string> {
  if (resolvedRoot) return resolvedRoot;
  const preferred = String(process.env.PAGES_ASSET_DIR || '/var/lib/vaulthost/pages').trim();
  try {
    await mkdir(preferred, { recursive: true });
    await access(preferred, constants.W_OK);
    resolvedRoot = preferred;
    return preferred;
  } catch {
    const fallback = path.join(process.cwd(), '.data', 'pages');
    await mkdir(fallback, { recursive: true });
    resolvedRoot = fallback;
    return fallback;
  }
}

function projectFsDir(root: string, projectId: string): string {
  return path.join(root, projectId);
}

function objectKey(projectId: string, relative: string): string {
  return `${projectId}/${relative}`;
}

async function writeFsFile(filePath: string, body: Buffer): Promise<boolean> {
  try {
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, body);
    return true;
  } catch {
    return false;
  }
}

async function readFsFile(filePath: string): Promise<Buffer | null> {
  try {
    return await readFile(filePath);
  } catch {
    return null;
  }
}

async function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function writePlatformFile(opts: {
  supabase: StorageLike;
  tenantId: string;
  projectId: string;
  relative: string;
  body: Buffer;
}): Promise<boolean> {
  return withTimeout(
    putStoredObject({
      supabase: opts.supabase,
      tenantId: opts.tenantId,
      bucketName: PAGES_ASSET_BUCKET,
      objectKey: objectKey(opts.projectId, opts.relative),
      body: opts.body,
      contentType: pagesAssetContentType(opts.relative),
    }).then((stored) => stored.ok),
    2500,
    false,
  );
}

async function readPlatformFile(opts: {
  supabase: StorageLike;
  tenantId: string;
  projectId: string;
  relative: string;
}): Promise<Buffer | null> {
  return withTimeout(
    getStoredObject({
      supabase: opts.supabase,
      tenantId: opts.tenantId,
      bucketName: PAGES_ASSET_BUCKET,
      objectKey: objectKey(opts.projectId, opts.relative),
    }).then((stored) => (stored.ok ? stored.body : null)),
    2500,
    null,
  );
}

async function publicStorageClient(): Promise<StorageLike | null> {
  try {
    const { getServiceRoleClient } = await import('@/lib/supabase/service-role');
    return getServiceRoleClient() as unknown as StorageLike;
  } catch {
    return null;
  }
}

export async function persistPagesAssets(opts: {
  supabase: StorageLike;
  tenantId: string;
  projectId: string;
  deploymentId: string;
  files: PagesAssetFile[];
}): Promise<{ ok: true; store: 'filesystem' | 'platform' | 'both'; fileCount: number } | { ok: false; message: string }> {
  const root = await pagesAssetRoot().catch(() => null);
  const manifest: PagesAssetManifest = {
    deploymentId: opts.deploymentId,
    files: opts.files.map((file) => file.path).sort(),
    updatedAt: new Date().toISOString(),
  };
  const manifestBody = Buffer.from(JSON.stringify(manifest), 'utf8');

  let fsOk = Boolean(root);
  if (root) {
    const projectDir = projectFsDir(root, opts.projectId);
    try {
      await rm(projectDir, { recursive: true, force: true });
    } catch {
      /* first publish has nothing to remove */
    }
    for (const file of opts.files) {
      const wrote = await writeFsFile(path.join(projectDir, opts.deploymentId, file.path), file.body);
      if (!wrote) fsOk = false;
    }
    const wroteManifest = await writeFsFile(path.join(projectDir, 'current.json'), manifestBody);
    if (!wroteManifest) fsOk = false;
  }

  let platformOk = true;
  for (const file of opts.files) {
    const wrote = await writePlatformFile({
      supabase: opts.supabase,
      tenantId: opts.tenantId,
      projectId: opts.projectId,
      relative: `${opts.deploymentId}/${file.path}`,
      body: file.body,
    });
    if (!wrote) platformOk = false;
  }
  const wrotePlatformManifest = await writePlatformFile({
    supabase: opts.supabase,
    tenantId: opts.tenantId,
    projectId: opts.projectId,
    relative: 'current.json',
    body: manifestBody,
  });
  if (!wrotePlatformManifest) platformOk = false;

  if (!fsOk && !platformOk) {
    return { ok: false, message: 'The uploaded files could not be stored on this deployment.' };
  }
  return {
    ok: true,
    store: fsOk && platformOk ? 'both' : fsOk ? 'filesystem' : 'platform',
    fileCount: opts.files.length,
  };
}

export async function readPagesManifest(opts: {
  projectId: string;
  tenantId: string;
  supabase?: StorageLike | null;
}): Promise<PagesAssetManifest | null> {
  const root = await pagesAssetRoot().catch(() => null);
  let raw: Buffer | null = null;
  if (root) {
    raw = await readFsFile(path.join(projectFsDir(root, opts.projectId), 'current.json'));
  }
  if (!raw) {
    const client = opts.supabase || (await publicStorageClient());
    if (client) {
      raw = await readPlatformFile({
        supabase: client,
        tenantId: opts.tenantId,
        projectId: opts.projectId,
        relative: 'current.json',
      });
    }
  }
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw.toString('utf8')) as PagesAssetManifest;
    if (!parsed?.deploymentId || !Array.isArray(parsed.files)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function readPagesAsset(opts: {
  projectId: string;
  tenantId: string;
  relativePath: string;
  supabase?: StorageLike | null;
}): Promise<{ body: Buffer; contentType: string } | null> {
  const relative = sanitizePagesAssetPath(opts.relativePath);
  if (!relative) return null;
  const manifest = await readPagesManifest(opts);
  if (!manifest) return null;
  if (!manifest.files.includes(relative)) return null;

  const root = await pagesAssetRoot().catch(() => null);
  let body: Buffer | null = null;
  if (root) {
    body = await readFsFile(path.join(projectFsDir(root, opts.projectId), manifest.deploymentId, relative));
  }
  if (!body) {
    const client = opts.supabase || (await publicStorageClient());
    if (client) {
      body = await readPlatformFile({
        supabase: client,
        tenantId: opts.tenantId,
        projectId: opts.projectId,
        relative: `${manifest.deploymentId}/${relative}`,
      });
    }
  }
  if (!body) return null;
  return { body, contentType: pagesAssetContentType(relative) };
}

export async function inspectPagesAssets(opts: {
  projectId: string;
  tenantId: string;
  supabase?: StorageLike | null;
}): Promise<{ stored: boolean; fileCount: number; hasIndex: boolean; deploymentId: string | null }> {
  const manifest = await readPagesManifest(opts);
  if (!manifest) return { stored: false, fileCount: 0, hasIndex: false, deploymentId: null };
  const hasIndex = manifest.files.includes('index.html') || manifest.files.some((file) => file.endsWith('/index.html'));
  return {
    stored: hasIndex,
    fileCount: manifest.files.length,
    hasIndex,
    deploymentId: manifest.deploymentId,
  };
}

export async function removePagesAssets(projectId: string): Promise<void> {
  const root = await pagesAssetRoot().catch(() => null);
  if (!root) return;
  await rm(projectFsDir(root, projectId), { recursive: true, force: true }).catch(() => undefined);
}

export function resolvePagesRequestPath(pathParts: string[] | undefined): {
  status: boolean;
  relative: string | null;
} {
  const parts = (pathParts || []).map((part) => decodeURIComponent(part)).filter(Boolean);
  if (parts[0] === PAGES_STATUS_SEGMENT) return { status: true, relative: null };
  if (parts.length === 0) return { status: false, relative: 'index.html' };
  const joined = parts.join('/');
  const sanitized = sanitizePagesAssetPath(joined);
  return { status: false, relative: sanitized };
}

export function candidatePagesPaths(relative: string, acceptHtml: boolean): string[] {
  const out = [relative];
  if (!relative.endsWith('/index.html')) {
    if (relative.endsWith('/')) out.push(`${relative}index.html`);
    else if (!path.extname(relative)) {
      out.push(`${relative}/index.html`);
      if (acceptHtml) out.push('index.html');
    }
  }
  return [...new Set(out)];
}
