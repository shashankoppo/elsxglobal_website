import { describe, expect, it } from 'vitest';
import { getModel, listModels, MODEL_REGISTRY } from '@/lib/models/registry';

const REQUIRED = [
  'res.users',
  'res.seats',
  'product.plan',
  'sale.quote',
  'mail.template',
  'helpdesk.ticket',
  'cloud.resource',
  'res.reseller',
  'res.partner',
  'ir.config',
  'mail.notification',
  'bus.event',
];

describe('IR model registry', () => {
  it('covers the north-star entities with fields and permissions', () => {
    for (const id of REQUIRED) {
      const model = getModel(id);
      expect(model, id).toBeTruthy();
      expect(model!.fields.length).toBeGreaterThan(0);
      expect(model!.permissions.read).toBeTruthy();
      expect(model!.permissions.write).toBeTruthy();
    }
    expect(listModels('admin').length).toBe(MODEL_REGISTRY.length);
    expect(getModel('sale.quote')?.table).toBe('sales_quotes');
  });
});
