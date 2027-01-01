/** On-deployment communication protocols for portal product desks. Client-safe. */

import { publishedBrowserOrigin } from '@/lib/platform/publicSite';
import { publishedTunnelOrigin, publishedTunnelUrl } from '@/lib/tunnel/publicOrigin';

export type ProductProtocolId =
  | 'storage'
  | 'database'
  | 'dns'
  | 'kv'
  | 'workers'
  | 'pages'
  | 'queues'
  | 'tunnels'
  | 'containers'
  | 'cdn'
  | 'waf'
  | 'onion'
  | 'ai';

export type ProtocolStep = { title: string; detail: string };

export type ProductProtocol = {
  id: ProductProtocolId;
  title: string;
  endpoint: string;
  auth: string;
  steps: ProtocolStep[];
  samples: Array<{ label: string; value: string }>;
};

function originOf(origin: string): string {
  return publishedBrowserOrigin(origin);
}

export function productProtocol(id: ProductProtocolId, origin: string, resource = ''): ProductProtocol {
  const base = originOf(origin);
  const name = resource || '<name>';
  switch (id) {
    case 'storage':
      return {
        id,
        title: 'Object storage protocol',
        endpoint: `${base}/api/v1/storage`,
        auth: 'Portal session or API key with storage:read / storage:write.',
        steps: [
          { title: 'Create a bucket', detail: 'The bucket is the durable object. Uploads and downloads belong to it.' },
          { title: 'Upload bytes', detail: 'Portal uploads stop at 10 MB. The same POST accepts multipart from the API.' },
          { title: 'Download', detail: 'Authenticated GET returns the object. Public buckets also answer at /s/<bucket>/<key>.' },
        ],
        samples: [
          { label: 'List buckets', value: `curl -H "Authorization: Bearer $VH_API_KEY" ${base}/api/v1/storage` },
          { label: 'Download object', value: `curl -H "Authorization: Bearer $VH_API_KEY" "${base}/api/cloud/storage?bucket=${name}&download=hello.txt" -o hello.txt` },
          { label: 'Public object URL', value: `${base}/s/${name}/hello.txt` },
        ],
      };
    case 'database':
      return {
        id,
        title: 'Managed database protocol',
        endpoint: `${base}/api/cloud/managed-db`,
        auth: 'Portal session. Host, port, and user appear after staff record them. The password is delivered separately.',
        steps: [
          { title: 'Request the instance', detail: 'Choose engine, plan, and region label. Status stays provisioning until a host is recorded.' },
          { title: 'Connect', detail: 'Use the recorded host and port with psql or a MySQL client after credentials arrive.' },
          { title: 'Query', detail: 'The desk query runner accepts read-only SELECT on PostgreSQL after host and credentials are stored.' },
        ],
        samples: [
          { label: 'psql', value: `psql "host=<host> port=<port> dbname=${name} user=<user>"` },
          { label: 'Read-only query', value: `curl -X POST ${base}/api/cloud/managed-db -H "Content-Type: application/json" -d "{\\"action\\":\\"query\\",\\"id\\":\\"<id>\\",\\"sql\\":\\"SELECT 1\\"}"` },
        ],
      };
    case 'dns':
      return {
        id,
        title: 'DNS protocol',
        endpoint: `${base}/api/v1/dns`,
        auth: 'Portal session or API key with dns:read / dns:write.',
        steps: [
          { title: 'Create the zone', detail: 'The zone is the durable object. Records belong to it.' },
          { title: 'Publish records', detail: 'A, AAAA, CNAME, MX, TXT, NS, SRV, CAA, and PTR are stored. PowerDNS is updated when that backend is configured.' },
          { title: 'Delegate nameservers', detail: 'Public resolution starts after the registrar points the domain at the nameservers on this desk.' },
        ],
        samples: [
          { label: 'List zones', value: `curl -H "Authorization: Bearer $VH_API_KEY" ${base}/api/v1/dns` },
          { label: 'Create record', value: `curl -X POST ${base}/api/v1/dns -H "Authorization: Bearer $VH_API_KEY" -H "Content-Type: application/json" -d "{\\"action\\":\\"create_record\\",\\"zone\\":\\"${name}\\",\\"type\\":\\"A\\",\\"name\\":\\"@\\",\\"content\\":\\"203.0.113.10\\"}"` },
        ],
      };
    case 'kv':
      return {
        id,
        title: 'Key-value protocol',
        endpoint: `${base}/api/v1/kv`,
        auth: 'Portal session or API key with kv:read / kv:write.',
        steps: [
          { title: 'Create a namespace', detail: 'Keys live inside one namespace on this account.' },
          { title: 'Put and get', detail: 'POST put writes a string value. GET with namespace and key reads it. Optional TTL expires the key.' },
          { title: 'Delete', detail: 'DELETE removes one key or the whole namespace.' },
        ],
        samples: [
          { label: 'Put key', value: `curl -X POST ${base}/api/v1/kv -H "Authorization: Bearer $VH_API_KEY" -H "Content-Type: application/json" -d "{\\"action\\":\\"put\\",\\"namespaceId\\":\\"<id>\\",\\"key\\":\\"config\\",\\"value\\":\\"on\\"}"` },
          { label: 'Get key', value: `curl -H "Authorization: Bearer $VH_API_KEY" "${base}/api/v1/kv?namespace=${name}&key=config"` },
        ],
      };
    case 'workers':
      return {
        id,
        title: 'Worker protocol',
        endpoint: `${base}/w/${name}/`,
        auth: 'Public invoke URL on this deployment. Deploy and edit stay on the portal session or API key.',
        steps: [
          { title: 'Save the script', detail: 'Use export default { fetch(request) { return new Response(...) } }.' },
          { title: 'Open the invoke URL', detail: 'Requests to /w/<name>/ run on this deployment. Suspended workers do not answer.' },
          { title: 'Read logs', detail: 'Each invoke writes a stored log line on the desk.' },
        ],
        samples: [
          { label: 'Invoke', value: `curl ${base}/w/${name}/` },
          { label: 'Deploy', value: `curl -X POST ${base}/api/v1/workers -H "Authorization: Bearer $VH_API_KEY" -H "Content-Type: application/json" -d "{\\"action\\":\\"deploy_worker\\",\\"name\\":\\"${name}\\",\\"script\\":\\"export default { async fetch() { return new Response('ok') } }\\"}"` },
        ],
      };
    case 'pages':
      return {
        id,
        title: 'Pages protocol',
        endpoint: `${base}/p/${name}/`,
        auth: 'Portal session or API key. The preview URL reports project and deployment state on this deployment.',
        steps: [
          { title: 'Create the project', detail: 'Store git remote, branch, build command, and optional hostname.' },
          { title: 'Record a deploy', detail: 'Deploy writes a deployment row and log lines. A builder runs only when that adapter is attached.' },
          { title: 'Open the preview URL', detail: '/p/<name>/ shows the stored project and latest deployment status.' },
        ],
        samples: [
          { label: 'Preview', value: `${base}/p/${name}/` },
          { label: 'List projects', value: `curl -H "Authorization: Bearer $VH_API_KEY" ${base}/api/v1/pages` },
        ],
      };
    case 'queues':
      return {
        id,
        title: 'Queue protocol',
        endpoint: `${base}/api/v1/queues`,
        auth: 'Portal session or API key with queues:read / queues:write.',
        steps: [
          { title: 'Create the queue', detail: 'The queue is the durable object. Messages belong to it.' },
          { title: 'Publish', detail: 'POST action publish stores the message on this deployment.' },
          { title: 'Consume and ack', detail: 'Consume returns a receipt. Ack deletes that message. Purge clears available messages.' },
        ],
        samples: [
          { label: 'Publish', value: `curl -X POST ${base}/api/v1/queues -H "Authorization: Bearer $VH_API_KEY" -H "Content-Type: application/json" -d "{\\"action\\":\\"publish\\",\\"name\\":\\"${name}\\",\\"message\\":\\"hello\\"}"` },
          { label: 'Consume', value: `curl -X POST ${base}/api/v1/queues -H "Authorization: Bearer $VH_API_KEY" -H "Content-Type: application/json" -d "{\\"action\\":\\"consume\\",\\"name\\":\\"${name}\\"}"` },
        ],
      };
    case 'tunnels':
      return {
        id,
        title: 'Tunnel protocol',
        endpoint: publishedTunnelUrl(name),
        auth: 'Connector token for the origin process. Public HTTP uses the published hostname path /t/<name>/ or a mapped customer hostname. Private clients use the client key.',
        steps: [
          { title: 'Create the named tunnel', detail: 'Copy the token once.' },
          { title: 'Run the connector', detail: 'The origin machine makes outbound HTTPS only. Install commands cover Linux, Linux user, macOS, Windows, FreeBSD, Docker, and Kubernetes.' },
          { title: 'Open the public URL', detail: 'HTTP and HTTPS status becomes Healthy after the connector checks in. Customer hostnames need a CNAME to this deployment. TCP and UDP stay on the private client connector.' },
        ],
        samples: [
          { label: 'Public URL', value: publishedTunnelUrl(name) },
          { label: 'List tunnels', value: `curl -H "Authorization: Bearer $VH_API_KEY" ${publishedTunnelOrigin()}/api/v1/tunnel` },
        ],
      };
    case 'containers':
      return {
        id,
        title: 'Container protocol',
        endpoint: `${base}/api/v1/containers`,
        auth: 'Portal session or API key. Scale, logs, and exec stay closed until an orchestrator is attached.',
        steps: [
          { title: 'Create a namespace', detail: 'Workloads belong to the namespace.' },
          { title: 'Record a workload', detail: 'Store image, requested replicas, and port.' },
          { title: 'Wait for the orchestrator', detail: 'Observed replicas appear only after a cluster adapter answers.' },
        ],
        samples: [
          { label: 'List namespaces', value: `curl -H "Authorization: Bearer $VH_API_KEY" ${base}/api/v1/containers` },
        ],
      };
    case 'cdn':
      return {
        id,
        title: 'CDN protocol',
        endpoint: `${base}/c/${name}/`,
        auth: 'Public cache URL on this deployment. Policy edits stay on the portal session.',
        steps: [
          { title: 'Save origin and TTL', detail: 'The policy stores the origin URL and cache lifetime.' },
          { title: 'Open the cache URL', detail: '/c/<policy>/ fetches the origin and caches the response on this deployment for the stored TTL.' },
          { title: 'Purge', detail: 'Purge drops the in-process cache for that policy.' },
        ],
        samples: [
          { label: 'Cache URL', value: `${base}/c/${name}/` },
          { label: 'Fetch through cache', value: `curl -I ${base}/c/${name}/` },
        ],
      };
    case 'waf':
      return {
        id,
        title: 'WAF protocol',
        endpoint: `${base}/api/cloud/waf`,
        auth: 'Portal session. Active policies inspect public /c/ and /w/ requests on this deployment.',
        steps: [
          { title: 'Create a policy', detail: 'Choose detect or block and the owasp_core ruleset.' },
          { title: 'Attach a hostname or leave it global', detail: 'A hostname limits the policy to matching public requests.' },
          { title: 'Send traffic', detail: 'Block mode returns 403 on a match. Detect mode allows the request and records the hit on the desk.' },
        ],
        samples: [
          { label: 'List policies', value: `curl ${base}/api/cloud/waf` },
        ],
      };
    case 'onion':
      return {
        id,
        title: 'Onion hosting protocol',
        endpoint: `${base}/api/cloud/onion`,
        auth: 'Portal session. Staff record the .onion hostname after fulfillment.',
        steps: [
          { title: 'File the request', detail: 'Status starts pending_manual.' },
          { title: 'Wait for the hostname', detail: 'The .onion name appears only after staff record it.' },
          { title: 'Point the target', detail: 'Update the target service after the hostname is recorded.' },
        ],
        samples: [
          { label: 'List requests', value: `curl ${base}/api/cloud/onion` },
        ],
      };
    case 'ai':
      return {
        id,
        title: 'AI gateway protocol',
        endpoint: `${base}/api/v1/ai/chat/completions`,
        auth: 'AI-scoped API key. Completions run after the gateway probe succeeds.',
        steps: [
          { title: 'Create a key', detail: 'The secret is shown once.' },
          { title: 'Call completions', detail: 'POST OpenAI-shaped chat completions with the key.' },
          { title: 'Watch usage', detail: 'Spend and request rows appear on the desk.' },
        ],
        samples: [
          { label: 'Chat completions', value: `curl -X POST ${base}/api/v1/ai/chat/completions -H "Authorization: Bearer $VH_AI_KEY" -H "Content-Type: application/json" -d "{\\"model\\":\\"gpt-4o-mini\\",\\"messages\\":[{\\"role\\":\\"user\\",\\"content\\":\\"hello\\"}]}"` },
        ],
      };
  }
}
