/**
 * In-process image transforms for the Images desk.
 * Bytes stay on this deployment. This is not a global Images CDN.
 */

import { access, constants, mkdir, readFile, rm, writeFile } from 'fs/promises';
import path from 'path';
import sharp from 'sharp';

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_IMAGE_EDGE = 4096;
export const IMAGE_FORMATS = ['jpeg', 'png', 'webp', 'avif'] as const;
export const IMAGE_FITS = ['cover', 'contain', 'fill', 'inside'] as const;

export type ImageFormat = (typeof IMAGE_FORMATS)[number];
export type ImageFit = (typeof IMAGE_FITS)[number];

export type ImageProbe = {
  ok: boolean;
  engine: 'sharp' | 'none';
  version: string | null;
  reason: string;
};

export type ImageMeta = {
  width: number;
  height: number;
  format: string;
  bytes: number;
  contentType: string;
};

export type TransformSpec = {
  width?: number;
  height?: number;
  fit: ImageFit;
  crop?: { left: number; top: number; width: number; height: number };
  format: ImageFormat;
  quality: number;
};

export type TransformResult = {
  body: Buffer;
  meta: ImageMeta;
  latencyMs: number;
};

let resolvedRoot: string | null = null;

function contentTypeFor(format: string): string {
  if (format === 'jpg' || format === 'jpeg') return 'image/jpeg';
  if (format === 'png') return 'image/png';
  if (format === 'webp') return 'image/webp';
  if (format === 'avif') return 'image/avif';
  if (format === 'gif') return 'image/gif';
  return 'application/octet-stream';
}

function extensionFor(format: string): string {
  if (format === 'jpeg' || format === 'jpg') return 'jpg';
  if (format === 'png' || format === 'webp' || format === 'avif' || format === 'gif') return format;
  return 'bin';
}

export async function probeImageRuntime(): Promise<ImageProbe> {
  try {
    const sample = await sharp({
      create: { width: 2, height: 2, channels: 3, background: { r: 16, g: 32, b: 48 } },
    })
      .png()
      .toBuffer();
    const meta = await sharp(sample).metadata();
    if (meta.width !== 2 || meta.height !== 2) {
      return { ok: false, engine: 'sharp', version: sharp.versions?.sharp || null, reason: 'The transform library loaded but the probe image did not round-trip.' };
    }
    return {
      ok: true,
      engine: 'sharp',
      version: sharp.versions?.sharp || null,
      reason: 'In-process sharp transforms answered the probe. This is not a global Images CDN.',
    };
  } catch (caught) {
    const detail = caught instanceof Error ? caught.message : 'probe failed';
    return { ok: false, engine: 'none', version: null, reason: `The transform library did not answer: ${detail.slice(0, 160)}` };
  }
}

export function sanitizeImageId(raw: unknown): string | null {
  const value = String(raw || '').trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) return null;
  return value.toLowerCase();
}

export function sanitizeVariantName(raw: unknown): string | null {
  const value = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!/^[a-z0-9][a-z0-9_-]{0,39}$/.test(value)) return null;
  return value;
}

export function parseTransformSpec(input: Record<string, unknown>): { ok: true; spec: TransformSpec } | { ok: false; error: string } {
  const formatRaw = String(input.format || 'webp').trim().toLowerCase();
  const format = (formatRaw === 'jpg' ? 'jpeg' : formatRaw) as ImageFormat;
  if (!IMAGE_FORMATS.includes(format)) return { ok: false, error: 'Format must be jpeg, png, webp, or avif.' };

  const fitRaw = String(input.fit || 'cover').trim().toLowerCase() as ImageFit;
  if (!IMAGE_FITS.includes(fitRaw)) return { ok: false, error: 'Fit must be cover, contain, fill, or inside.' };

  const quality = input.quality == null || input.quality === '' ? 80 : Number(input.quality);
  if (!Number.isInteger(quality) || quality < 1 || quality > 100) return { ok: false, error: 'Quality must be an integer from 1 to 100.' };

  const width = optionalEdge(input.width);
  if (width === 'invalid') return { ok: false, error: `Width must be an integer from 1 to ${MAX_IMAGE_EDGE}.` };
  const height = optionalEdge(input.height);
  if (height === 'invalid') return { ok: false, error: `Height must be an integer from 1 to ${MAX_IMAGE_EDGE}.` };

  let crop: TransformSpec['crop'];
  const cropRaw = input.crop && typeof input.crop === 'object' ? (input.crop as Record<string, unknown>) : null;
  if (cropRaw && (cropRaw.width != null || cropRaw.height != null || cropRaw.left != null || cropRaw.top != null)) {
    const left = Number(cropRaw.left);
    const top = Number(cropRaw.top);
    const cropWidth = Number(cropRaw.width);
    const cropHeight = Number(cropRaw.height);
    if (![left, top, cropWidth, cropHeight].every((n) => Number.isInteger(n) && n >= 0)) {
      return { ok: false, error: 'Crop needs integer left, top, width, and height.' };
    }
    if (cropWidth < 1 || cropHeight < 1 || cropWidth > MAX_IMAGE_EDGE || cropHeight > MAX_IMAGE_EDGE) {
      return { ok: false, error: `Crop size must be from 1 to ${MAX_IMAGE_EDGE} pixels.` };
    }
    crop = { left, top, width: cropWidth, height: cropHeight };
  }

  if (!width && !height && !crop && formatRaw === '' && input.quality == null) {
    return { ok: false, error: 'Set a resize, crop, format, or quality change before transforming.' };
  }

  return { ok: true, spec: { width: width || undefined, height: height || undefined, fit: fitRaw, crop, format, quality } };
}

function optionalEdge(raw: unknown): number | undefined | 'invalid' {
  if (raw == null || raw === '') return undefined;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > MAX_IMAGE_EDGE) return 'invalid';
  return value;
}

export async function inspectImage(body: Buffer): Promise<ImageMeta | { error: string }> {
  if (!body.length) return { error: 'The image file is empty.' };
  if (body.length > MAX_IMAGE_BYTES) return { error: `Image uploads are limited to ${Math.round(MAX_IMAGE_BYTES / (1024 * 1024))} MB.` };
  try {
    const meta = await sharp(body, { failOn: 'truncated', limitInputPixels: MAX_IMAGE_EDGE * MAX_IMAGE_EDGE }).metadata();
    const format = String(meta.format || '');
    const width = Number(meta.width) || 0;
    const height = Number(meta.height) || 0;
    if (!width || !height) return { error: 'The file is not a readable image.' };
    if (width > MAX_IMAGE_EDGE || height > MAX_IMAGE_EDGE) {
      return { error: `Images larger than ${MAX_IMAGE_EDGE}px on either edge are not accepted.` };
    }
    if (!['jpeg', 'jpg', 'png', 'webp', 'avif', 'gif'].includes(format)) {
      return { error: 'Upload a JPEG, PNG, WebP, AVIF, or GIF image.' };
    }
    return { width, height, format: format === 'jpg' ? 'jpeg' : format, bytes: body.length, contentType: contentTypeFor(format) };
  } catch {
    return { error: 'The file is not a readable image.' };
  }
}

export async function transformImage(body: Buffer, spec: TransformSpec): Promise<TransformResult | { error: string }> {
  const started = Date.now();
  try {
    let pipeline = sharp(body, { failOn: 'truncated', limitInputPixels: MAX_IMAGE_EDGE * MAX_IMAGE_EDGE }).rotate();
    const source = await pipeline.metadata();
    const sourceWidth = Number(source.width) || 0;
    const sourceHeight = Number(source.height) || 0;
    if (spec.crop) {
      if (spec.crop.left + spec.crop.width > sourceWidth || spec.crop.top + spec.crop.height > sourceHeight) {
        return { error: 'Crop is outside the source image.' };
      }
      pipeline = pipeline.extract(spec.crop);
    }
    if (spec.width || spec.height) {
      pipeline = pipeline.resize({
        width: spec.width,
        height: spec.height,
        fit: spec.fit,
        withoutEnlargement: false,
      });
    }
    if (spec.format === 'jpeg') pipeline = pipeline.jpeg({ quality: spec.quality, mozjpeg: true });
    else if (spec.format === 'png') pipeline = pipeline.png({ quality: spec.quality });
    else if (spec.format === 'webp') pipeline = pipeline.webp({ quality: spec.quality });
    else pipeline = pipeline.avif({ quality: spec.quality });

    const out = await pipeline.toBuffer({ resolveWithObject: true });
    const latencyMs = Date.now() - started;
    return {
      body: out.data,
      latencyMs,
      meta: {
        width: out.info.width,
        height: out.info.height,
        format: spec.format,
        bytes: out.data.length,
        contentType: contentTypeFor(spec.format),
      },
    };
  } catch (caught) {
    const detail = caught instanceof Error ? caught.message : 'transform failed';
    return { error: `The transform did not complete: ${detail.slice(0, 180)}` };
  }
}

export async function imagesAssetRoot(): Promise<string> {
  if (resolvedRoot) return resolvedRoot;
  const preferred = String(process.env.IMAGES_ASSET_DIR || '/var/lib/vaulthost/images').trim();
  try {
    await mkdir(preferred, { recursive: true });
    await access(preferred, constants.W_OK);
    resolvedRoot = preferred;
    return preferred;
  } catch {
    const fallback = path.join(process.cwd(), '.data', 'images');
    await mkdir(fallback, { recursive: true });
    resolvedRoot = fallback;
    return fallback;
  }
}

function ownerDir(root: string, userId: string, resourceId: string): string {
  return path.join(root, userId, resourceId);
}

function originalPath(dir: string, format: string): string {
  return path.join(dir, `original.${extensionFor(format)}`);
}

function variantPath(dir: string, name: string, format: string): string {
  return path.join(dir, 'variants', `${name}.${extensionFor(format)}`);
}

export async function storeOriginalImage(opts: {
  userId: string;
  resourceId: string;
  body: Buffer;
  format: string;
}): Promise<{ ok: true; relative: string } | { ok: false; error: string }> {
  const userId = sanitizeImageId(opts.userId);
  const resourceId = sanitizeImageId(opts.resourceId);
  if (!userId || !resourceId) return { ok: false, error: 'Image storage ids are invalid.' };
  const root = await imagesAssetRoot();
  const dir = ownerDir(root, userId, resourceId);
  await mkdir(dir, { recursive: true });
  const filePath = originalPath(dir, opts.format);
  await writeFile(filePath, opts.body);
  return { ok: true, relative: path.relative(root, filePath).split(path.sep).join('/') };
}

export async function storeVariantImage(opts: {
  userId: string;
  resourceId: string;
  name: string;
  body: Buffer;
  format: string;
}): Promise<{ ok: true; relative: string } | { ok: false; error: string }> {
  const userId = sanitizeImageId(opts.userId);
  const resourceId = sanitizeImageId(opts.resourceId);
  const name = sanitizeVariantName(opts.name);
  if (!userId || !resourceId || !name) return { ok: false, error: 'Variant storage ids are invalid.' };
  const root = await imagesAssetRoot();
  const dir = ownerDir(root, userId, resourceId);
  await mkdir(path.join(dir, 'variants'), { recursive: true });
  const filePath = variantPath(dir, name, opts.format);
  await writeFile(filePath, opts.body);
  return { ok: true, relative: path.relative(root, filePath).split(path.sep).join('/') };
}

export async function readStoredImage(opts: {
  userId: string;
  resourceId: string;
  variant?: string | null;
  format: string;
}): Promise<{ ok: true; body: Buffer; contentType: string } | { ok: false; error: string }> {
  const userId = sanitizeImageId(opts.userId);
  const resourceId = sanitizeImageId(opts.resourceId);
  if (!userId || !resourceId) return { ok: false, error: 'Image storage ids are invalid.' };
  const root = await imagesAssetRoot();
  const dir = ownerDir(root, userId, resourceId);
  const filePath = opts.variant
    ? variantPath(dir, opts.variant, opts.format)
    : originalPath(dir, opts.format);
  try {
    const body = await readFile(filePath);
    return { ok: true, body, contentType: contentTypeFor(opts.format) };
  } catch {
    return { ok: false, error: 'The stored image bytes were not found.' };
  }
}

export async function removeStoredImage(opts: {
  userId: string;
  resourceId: string;
  variant?: string | null;
  format?: string;
}): Promise<void> {
  const userId = sanitizeImageId(opts.userId);
  const resourceId = sanitizeImageId(opts.resourceId);
  if (!userId || !resourceId) return;
  const root = await imagesAssetRoot();
  const dir = ownerDir(root, userId, resourceId);
  if (opts.variant && opts.format) {
    await rm(variantPath(dir, opts.variant, opts.format), { force: true });
    return;
  }
  await rm(dir, { recursive: true, force: true });
}
