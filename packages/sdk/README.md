# `@vaulthost/sdk`

Official **TypeScript** client for VaultHost APIs (DNS, compute, storage, Action Gateway, MCP, VaultAnalytics).

Source of truth in the monorepo: `lib/sdk/index.ts`. Build with `node tools/build-sdk-package.mjs`.

## Install

Download the pack from `/vaulthost/downloads` or `GET /api/downloads/sdk-typescript`.

This package is **not** published on npm. Until a registry publish exists, unzip the pack or import from the app:

```ts
import { VaultHost } from '@/lib/sdk';
```

## Honesty

- TypeScript SDK: this package.
- Go / Python / Terraform providers: **not published** — do not market them until they exist.
- VaultAnalytics is first-party. Mixpanel is a competitor and is not supported.

## Quickstart

```ts
import { VaultHost } from '@vaulthost/sdk';

const vh = new VaultHost({
  apiKey: process.env.VAULTHOST_API_KEY,
  baseUrl: 'https://www.elsxglobal.com',
});

await vh.analytics.ingest(process.env.VAULTANALYTICS_WRITE_KEY!, [
  { event_name: 'pageview', path: '/', visitor_id: 'anon-1' },
]);
```

OpenAPI: `GET /api/openapi`
