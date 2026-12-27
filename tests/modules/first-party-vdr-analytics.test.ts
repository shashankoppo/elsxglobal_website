import { describe, expect, it } from 'vitest';
import { productLicenseTier } from '@/lib/licensing/products';
import { getPlan } from '@/lib/platform/plan-registry';
import { getProductContract } from '@vaulthost/contracts';
import fs from 'fs';
import path from 'path';

describe('first-party VaultAnalytics and VaultVDR', () => {
  it('keeps Mixpanel out and licenses analytics as a sellable module', () => {
    expect(getProductContract('analytics')?.firstPartyReplacementFor).toBe('mixpanel');
    expect(getPlan('analytics-starter')?.features.join(' ')).toMatch(/First-party event store/);
    expect(getPlan('analytics-license-pro')?.price_monthly_paise).toBe(499000);
    expect(productLicenseTier('analytics', 'business').features.dedicated_instance).toBe(true);
    const ingest = fs.readFileSync(path.join(process.cwd(), 'lib/modules/analytics/service.ts'), 'utf8');
    expect(ingest).toMatch(/never Mixpanel/);
  });

  it('ships a first-party VDR kernel with dedicated deploy files', () => {
    expect(getProductContract('vdr')?.dedicatedInstance).toBe(true);
    expect(getPlan('vdr-license-pro')?.category).toBe('marketplace');
    expect(productLicenseTier('vdr', 'starter').skuId).toBe('vdr-coneshare-starter');
    expect(fs.existsSync(path.join(process.cwd(), 'lib/modules/vdr/service.ts'))).toBe(true);
    expect(fs.existsSync(path.join(process.cwd(), 'app/api/vdr/route.ts'))).toBe(true);
    expect(fs.existsSync(path.join(process.cwd(), 'app/(portal)/portal/vdr/page.tsx'))).toBe(true);
    expect(fs.existsSync(path.join(process.cwd(), 'app/(portal)/portal/licenses/page.tsx'))).toBe(true);
    expect(fs.existsSync(path.join(process.cwd(), 'app/admin/vdr/page.tsx'))).toBe(true);
    expect(fs.existsSync(path.join(process.cwd(), 'app/admin/licenses/page.tsx'))).toBe(true);
    expect(fs.existsSync(path.join(process.cwd(), 'deploy/docker-compose.vaultanalytics.yml'))).toBe(true);
    expect(fs.existsSync(path.join(process.cwd(), 'deploy/docker-compose.vaultvdr.yml'))).toBe(true);
    const vdr = fs.readFileSync(path.join(process.cwd(), 'lib/modules/vdr/service.ts'), 'utf8');
    expect(vdr).toMatch(/First-party VaultVDR/);
    expect(vdr).not.toMatch(/mixpanel/i);
  });
});
