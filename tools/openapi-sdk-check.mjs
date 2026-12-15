/**
 * Drift guard: OpenAPI paths must exist as app routes; SDK endpoint strings must appear in OpenAPI.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function walkRoutes(dir, base = '') {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name.startsWith('_') || ent.name === 'node_modules') continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      const seg = ent.name.startsWith('[...') ? '*' : ent.name.startsWith('[') ? ':' : ent.name;
      out.push(...walkRoutes(full, `${base}/${seg}`));
    } else if (ent.name === 'route.ts' || ent.name === 'route.js') {
      out.push(base || '/');
    }
  }
  return out;
}

const openapiSrc = fs.readFileSync(path.join(root, 'app/api/openapi/route.ts'), 'utf8');
const pathMatches = [...openapiSrc.matchAll(/['"](\/api\/[^'"]+)['"]\s*:/g)].map((m) => m[1]);
const openapiPaths = [...new Set(pathMatches)];

const live = new Set(walkRoutes(path.join(root, 'app', 'api')));

function routeExists(apiPath) {
  // Exact or prefix match for dynamic segments
  if (live.has(apiPath)) return true;
  const parts = apiPath.split('/').filter(Boolean);
  for (const livePath of live) {
    const liveParts = livePath.split('/').filter(Boolean);
    if (liveParts.length !== parts.length) continue;
    let ok = true;
    for (let i = 0; i < parts.length; i++) {
      if (liveParts[i].startsWith(':') || liveParts[i] === '*') continue;
      if (liveParts[i] !== parts[i]) {
        ok = false;
        break;
      }
    }
    if (ok) return true;
  }
  // Next app routes use folder names without /api prefix duplication
  const withoutApi = apiPath.replace(/^\/api/, '') || '/';
  for (const livePath of live) {
    if (livePath === withoutApi || livePath.replace(/\/:/g, '/').includes(withoutApi.split('/').pop())) {
      // weaker fallback: check nested folders exist
    }
  }
  const folder = path.join(root, 'app', ...apiPath.split('/').filter(Boolean));
  return fs.existsSync(path.join(folder, 'route.ts')) || fs.existsSync(path.join(folder, 'route.js'));
}

const missingRoutes = openapiPaths.filter((p) => !routeExists(p));

const sdkSrc = fs.readFileSync(path.join(root, 'lib/sdk/index.ts'), 'utf8');
const sdkEndpoints = [...sdkSrc.matchAll(/['"](\/api\/[^'"`?]+)(?:\?|['"`])/g)].map((m) => m[1]);
const uniqueSdk = [...new Set(sdkEndpoints)];
const sdkMissingInOpenapi = uniqueSdk.filter((ep) => !openapiPaths.some((op) => ep === op || ep.startsWith(op + '/')));

let failed = false;
if (missingRoutes.length) {
  console.error('OpenAPI paths without app/api route:', missingRoutes);
  failed = true;
}
if (sdkMissingInOpenapi.length) {
  console.error('SDK endpoints missing from OpenAPI paths:', sdkMissingInOpenapi);
  failed = true;
}

if (failed) {
  process.exit(1);
}
console.log(`openapi-sdk-check ok — ${openapiPaths.length} OpenAPI paths, ${uniqueSdk.length} SDK endpoints`);
