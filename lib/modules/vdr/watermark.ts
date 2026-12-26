/**
 * First-party VaultVDR watermark overlay. Not a certified government VDR.
 */

export function vdrWatermarkLabel(opts: {
  tokenPrefix: string;
  email?: string | null;
  viewedAt?: string;
}): string {
  const when = opts.viewedAt || new Date().toISOString();
  const who = String(opts.email || '').trim() || opts.tokenPrefix;
  return `VaultVDR ${who} ${opts.tokenPrefix} ${when}`;
}

export function applyVdrWatermark(opts: {
  body: Buffer;
  contentType: string;
  label: string;
  download?: boolean;
}): { body: Buffer; contentType: string; headers: Record<string, string> } {
  const label = opts.label.replace(/[<>&"]/g, '');
  const headers: Record<string, string> = {
    'X-VaultVDR-Watermark': label.slice(0, 180),
    'Cache-Control': 'no-store',
  };
  const type = String(opts.contentType || 'application/octet-stream').toLowerCase();
  const overlay = `<div style="position:fixed;inset:0;pointer-events:none;z-index:9999;display:flex;align-items:center;justify-content:center;opacity:.22;font:16px sans-serif;transform:rotate(-24deg);white-space:pre-wrap;text-align:center">${label}</div>`;

  if (type.startsWith('text/html') || type.startsWith('text/plain') || type.includes('json')) {
    const text = opts.body.toString('utf8');
    const html = `<!doctype html><html><body>${overlay}<pre>${escapeHtml(text)}</pre></body></html>`;
    return { body: Buffer.from(html, 'utf8'), contentType: 'text/html; charset=utf-8', headers };
  }

  if (type.startsWith('image/')) {
    const b64 = opts.body.toString('base64');
    const html = `<!doctype html><html><body>${overlay}<img alt="watermarked view" src="data:${type};base64,${b64}" style="max-width:100%"/></body></html>`;
    return { body: Buffer.from(html, 'utf8'), contentType: 'text/html; charset=utf-8', headers };
  }

  const b64 = opts.body.toString('base64');
  const html = `<!doctype html><html><body>${overlay}<p>Watermarked VaultVDR document.</p><p>${escapeHtml(label)}</p><a download="vaulthost-vdr-document" href="data:${type};base64,${b64}">Download watermarked copy</a></body></html>`;
  if (opts.download) {
    headers['Content-Disposition'] = 'inline';
  }
  return { body: Buffer.from(html, 'utf8'), contentType: 'text/html; charset=utf-8', headers };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
