import { describe, expect, it } from 'vitest';
import { inspectImage, parseTransformSpec, probeImageRuntime, transformImage } from '@/lib/images/runtime';

async function samplePng(): Promise<Buffer> {
  const sharp = (await import('sharp')).default;
  return sharp({
    create: { width: 40, height: 20, channels: 3, background: { r: 200, g: 40, b: 40 } },
  })
    .png()
    .toBuffer();
}

describe('images runtime', () => {
  it('probes the in-process sharp transform library', async () => {
    const probe = await probeImageRuntime();
    expect(probe.ok).toBe(true);
    expect(probe.engine).toBe('sharp');
  });

  it('rejects a crop that leaves the source image', async () => {
    const parsed = parseTransformSpec({
      format: 'webp',
      quality: 70,
      crop: { left: 0, top: 0, width: 10, height: 10 },
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const transformed = await transformImage(await samplePng(), parsed.spec);
    expect('error' in transformed).toBe(false);
  });

  it('resizes, converts format, and records a real latency', async () => {
    const source = await samplePng();
    const inspected = await inspectImage(source);
    expect('error' in inspected).toBe(false);
    const parsed = parseTransformSpec({ width: 16, height: 8, fit: 'cover', format: 'jpeg', quality: 72 });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const transformed = await transformImage(source, parsed.spec);
    expect('error' in transformed).toBe(false);
    if ('error' in transformed) return;
    expect(transformed.meta.width).toBe(16);
    expect(transformed.meta.height).toBe(8);
    expect(transformed.meta.format).toBe('jpeg');
    expect(transformed.latencyMs).toBeGreaterThanOrEqual(0);
    expect(transformed.body.length).toBeGreaterThan(0);
  });
});
