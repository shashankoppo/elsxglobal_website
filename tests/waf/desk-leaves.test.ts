import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { inspectRequest } from '@/lib/waf/inspect';

const ROOT = process.cwd();

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('customer waf desk leaves', () => {
  it('covers overview, rules, events, and settings with create, enable, disable, inspect, and confirmation retry', () => {
    const leaves = read('components/portal/leaves/WafLeaves.tsx');
    expect(leaves).toMatch(/leaf === 'overview'/);
    expect(leaves).toMatch(/leaf === 'rules'/);
    expect(leaves).toMatch(/leaf === 'events'/);
    expect(leaves).toMatch(/leaf === 'settings'/);
    expect(leaves).toMatch(/Create policy/);
    expect(leaves).toMatch(/Enable/);
    expect(leaves).toMatch(/Disable/);
    expect(leaves).toMatch(/Inspect sample request/);
    expect(leaves).toMatch(/Probe \/c\/ or \/w\//);
    expect(leaves).toMatch(/useLeafGatewayConfirm/);
    expect(leaves).toMatch(/withGatewayOptions/);
    expect(leaves).toMatch(/confirmationToken/);
    expect(leaves).toMatch(/hasData=\{state.hasData\}/);
    expect(leaves).toMatch(/refreshing=\{state.refreshing\}/);
    expect(leaves).toMatch(/No WAF policies/);
    expect(leaves).toMatch(/Hits stay unpublished|Hits unavailable|hits are not published/i);
    expect(leaves).not.toMatch(/JSON\.stringify\(next\.decision/);
    expect(leaves).not.toMatch(/managed WAF fleet is live|blocked attacks: \d/i);
  });

  it('keeps the cloud overview desk able to enable, disable, inspect, and retry confirmation', () => {
    const page = read('app/(portal)/portal/cloud/waf/page.tsx');
    expect(page).toMatch(/Disable/);
    expect(page).toMatch(/Enable/);
    expect(page).toMatch(/Inspect sample/);
    expect(page).toMatch(/Probe \/c\/ or \/w\//);
    expect(page).toMatch(/confirmationToken|useLeafGatewayConfirm/);
    expect(page).toMatch(/stepUpAuthToken|withGatewayOptions/);
    expect(page).toMatch(/diffPreview|gatewayPayload|intentId|useLeafGatewayConfirm/);
    expect(page).toMatch(/Hits unavailable|Rule hits/);
    expect(page).toMatch(/could not be loaded/);
  });

  it('returns inspect honesty for inactive policies without publishing hits', () => {
    const route = read('app/api/cloud/waf/route.ts');
    expect(route).toMatch(/liveInspect/);
    expect(route).toMatch(/Live \/c\/ and \/w\/ skip it/);
    expect(route).toMatch(/WAF_ADAPTER_NOT_CONFIGURED/);
    expect(route).toMatch(/auth\.getUser\(\)|getCloudRequestUser/);
  });

  it('matches detect and block decisions for the same attack sample', () => {
    const sample = { url: 'https://app.example.com/login?q=1%3D1', body: "or '1'='1'" };
    expect(inspectRequest({ ...sample, mode: 'detect' }).action).toBe('detect');
    expect(inspectRequest({ ...sample, mode: 'block' }).action).toBe('block');
    expect(inspectRequest({ url: 'https://app.example.com/', mode: 'block' }).action).toBe('allow');
  });
});
