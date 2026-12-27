import { describe, expect, it } from 'vitest';
import { dealRoomKindLabel } from '@/lib/modules/deal-room/labels';
import { dealRoomKindLabel as compatLabel } from '@/lib/deal-room/labels';
import { productLicenseTier } from '@/lib/licensing/products';
import { getPlan } from '@/lib/platform/plan-registry';
import { getProductContract } from '@vaulthost/contracts';
import fs from 'fs';
import path from 'path';

describe('deal room module extract', () => {
  it('keeps the compatibility barrel and licenses the module', () => {
    expect(dealRoomKindLabel('investor')).toBe(compatLabel('investor'));
    expect(getProductContract('deal_room')?.dedicatedInstance).toBe(true);
    expect(getProductContract('deal_room')?.licenseSkuPrefix).toBe('lic-deal-room');
    expect(getPlan('deal-room-license-starter')?.price_monthly_paise).toBe(199900);
    expect(productLicenseTier('deal_room', 'business').features.dedicated_instance).toBe(true);
    expect(fs.existsSync(path.join(process.cwd(), 'lib/modules/deal-room/rooms.ts'))).toBe(true);
    expect(fs.existsSync(path.join(process.cwd(), 'deploy/docker-compose.dealroom.yml'))).toBe(true);
    const api = fs.readFileSync(path.join(process.cwd(), 'app/api/deal-room/route.ts'), 'utf8');
    expect(api).toMatch(/@\/lib\/modules\/deal-room/);
    expect(api).toMatch(/dealRoomOwnerMayAct/);
    expect(fs.readFileSync(path.join(process.cwd(), 'lib/partners/deal-room-access.ts'), 'utf8')).toMatch(/callerModuleLicenseBlocks/);
  });
});
