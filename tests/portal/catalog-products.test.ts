import { describe, expect, it } from 'vitest';
import { inventoryKinds } from '@/lib/portal/service-catalog';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import {
  CATALOG_PRODUCT_IDS,
  catalogProductById,
  catalogProductIdsMatchInventory,
  leafEditorFor,
} from '@/lib/portal/catalog-products';

describe('catalog product consoles', () => {
  it('covers every inventory catalog desk', () => {
    expect(catalogProductIdsMatchInventory()).toBe(true);
    expect(CATALOG_PRODUCT_IDS).toHaveLength(61);
    expect(inventoryKinds()).toHaveLength(61);
  });

  it('gives each desk product fields and a leaf editor for every family leaf', () => {
    for (const id of inventoryKinds()) {
      const product = catalogProductById(id);
      const service = catalogServiceById(id);
      expect(product, id).toBeTruthy();
      expect(service, id).toBeTruthy();
      expect(product!.fields.length).toBeGreaterThan(0);
      expect(product!.honesty).toMatch(/Empty stays empty/);
      expect(product!.honesty).not.toMatch(/Cloudflare|AWS|GCP|ICANN|S3-compatible/i);
      for (const leaf of leavesForService(service!)) {
        if (leaf.id === 'overview') continue;
        const editor = leafEditorFor(id, leaf.id);
        expect(editor, `${id}/${leaf.id}`).toBeTruthy();
        expect(editor!.action).toBe(leaf.action);
      }
    }
  });
});
