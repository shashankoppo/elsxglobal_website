import { access, constants, mkdir, readFile, rm, writeFile } from 'fs/promises';
import path from 'path';

export const MAX_STREAM_BYTES = 40 * 1024 * 1024;
const ALLOWED = new Set(['video/mp4', 'video/webm', 'video/ogg', 'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav']);

let resolvedRoot: string | null = null;

export async function streamAssetRoot(): Promise<string> {
  if (resolvedRoot) return resolvedRoot;
  const preferred = String(process.env.STREAM_ASSET_DIR || '/var/lib/vaulthost/stream').trim();
  try {
    await mkdir(preferred, { recursive: true });
    await access(preferred, constants.W_OK);
    resolvedRoot = preferred;
    return preferred;
  } catch {
    const fallback = path.join(process.cwd(), '.data', 'stream');
    await mkdir(fallback, { recursive: true });
    resolvedRoot = fallback;
    return fallback;
  }
}

function assetPath(root: string, userId: string, resourceId: string): string {
  return path.join(root, userId, resourceId, 'media.bin');
}

export function streamContentType(raw: string, filename: string): string | null {
  const type = String(raw || '').trim().toLowerCase();
  if (ALLOWED.has(type)) return type;
  const lower = filename.toLowerCase();
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.ogg')) return 'video/ogg';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.m4a')) return 'audio/mp4';
  if (lower.endsWith('.wav')) return 'audio/wav';
  return null;
}

export async function storeStreamAsset(opts: {
  userId: string;
  resourceId: string;
  body: Buffer;
}): Promise<void> {
  const root = await streamAssetRoot();
  const dir = path.join(root, opts.userId, opts.resourceId);
  await mkdir(dir, { recursive: true });
  await writeFile(assetPath(root, opts.userId, opts.resourceId), opts.body);
}

export async function readStreamAsset(userId: string, resourceId: string): Promise<Buffer | null> {
  try {
    const root = await streamAssetRoot();
    return await readFile(assetPath(root, userId, resourceId));
  } catch {
    return null;
  }
}

export async function removeStreamAsset(userId: string, resourceId: string): Promise<void> {
  try {
    const root = await streamAssetRoot();
    await rm(path.join(root, userId, resourceId), { recursive: true, force: true });
  } catch {
    /* missing */
  }
}

export function streamPlaybackPath(id: string): string {
  return `/api/portal/ai-storage-runtime?product=stream&id=${encodeURIComponent(id)}&playback=1`;
}
