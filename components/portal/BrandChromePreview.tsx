'use client';

/**
 * Live preview of reseller portal chrome — logo, name, accent, tagline, support.
 * Used on Reseller → Brand kit and Partner settings.
 */

export type BrandChromePreviewProps = {
  displayName: string;
  logoUrl?: string | null;
  primaryColor?: string | null;
  tagline?: string | null;
  supportEmail?: string | null;
};

export function BrandChromePreview({
  displayName,
  logoUrl,
  primaryColor,
  tagline,
  supportEmail,
}: BrandChromePreviewProps) {
  const accent =
    primaryColor && /^#[0-9A-Fa-f]{6}$/.test(primaryColor.trim())
      ? primaryColor.trim()
      : '#0ea5e9';
  const name = (displayName || '').trim() || 'Your company';
  const safeLogo = logoUrl && /^https:\/\//i.test(logoUrl.trim()) ? logoUrl.trim() : null;

  return (
    <div
      className="rounded-xl border border-border overflow-hidden bg-background"
      style={{ ['--brand-accent' as string]: accent }}
    >
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground px-3 py-2 border-b border-border bg-muted/30">
        Customer portal chrome preview
      </p>
      <div className="flex">
        <aside className="w-40 shrink-0 border-r border-border p-3 space-y-3 bg-muted/20">
          <div className="flex items-center gap-2 min-w-0">
            {safeLogo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={safeLogo} alt="" className="h-7 w-7 object-contain rounded" />
            ) : (
              <div
                className="h-7 w-7 rounded flex items-center justify-center text-[10px] font-bold text-white"
                style={{ backgroundColor: accent }}
              >
                {(name[0] || 'B').toUpperCase()}
              </div>
            )}
            <span className="text-xs font-semibold truncate" style={{ color: accent }}>
              {name}
            </span>
          </div>
          {tagline ? (
            <p className="text-[10px] text-muted-foreground line-clamp-2">{tagline}</p>
          ) : null}
          <div className="space-y-1">
            <div
              className="rounded px-2 py-1 text-[10px] font-medium border"
              style={{
                backgroundColor: `${accent}18`,
                borderColor: `${accent}40`,
                color: accent,
              }}
            >
              Dashboard
            </div>
            <div className="rounded px-2 py-1 text-[10px] text-muted-foreground">Billing</div>
            <div className="rounded px-2 py-1 text-[10px] text-muted-foreground">Support</div>
          </div>
        </aside>
        <div className="flex-1 p-3 space-y-2 min-w-0">
          <div className="h-6 rounded bg-muted/40 border border-border" />
          <div className="h-16 rounded border border-dashed border-border bg-muted/20 flex items-center justify-center text-[10px] text-muted-foreground px-2 text-center">
            Linked customers see this chrome after save + invite/link
          </div>
          {supportEmail ? (
            <p className="text-[10px] text-muted-foreground truncate">Support · {supportEmail}</p>
          ) : (
            <p className="text-[10px] text-muted-foreground">Add a support email for the user menu</p>
          )}
        </div>
      </div>
    </div>
  );
}
