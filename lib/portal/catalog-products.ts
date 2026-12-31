/**
 * Product-specific field, column, and leaf-editor schemas for the 61 catalog desks.
 * Values persist on catalog row metadata. Empty stays empty. No invented runtime.
 */

import { catalogServiceById, inventoryKinds } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';

export type CatalogFieldType = 'text' | 'textarea' | 'select' | 'password' | 'number' | 'url' | 'hostname';

export type CatalogProductField = {
  key: string;
  label: string;
  placeholder?: string;
  type?: CatalogFieldType;
  options?: string[];
  create?: boolean;
  edit?: boolean;
  secret?: boolean;
  column?: boolean;
};

export type CatalogLeafEditor = {
  leaf: string;
  title: string;
  hint: string;
  action: string;
  stateKey: string;
  submitLabel: string;
  fields: CatalogProductField[];
  showEvents?: boolean;
};

export type CatalogProduct = {
  id: string;
  resourceNoun: string;
  createTitle: string;
  honesty: string;
  emptyHint: string;
  deleteLabel: string;
  fields: CatalogProductField[];
  columns: string[];
  filterKeys: string[];
  leafCopy: Record<string, { title: string; hint: string; submitLabel: string; fields: CatalogProductField[] }>;
};

const HONESTY =
  'These are inventory and control records on this deployment until a dedicated backend is attached. Empty stays empty.';

function f(
  key: string,
  label: string,
  placeholder?: string,
  extra: Partial<CatalogProductField> = {}
): CatalogProductField {
  return { key, label, placeholder, create: true, edit: true, column: true, ...extra };
}

function secretField(key: string, label: string, placeholder?: string): CatalogProductField {
  return { key, label, placeholder, type: 'password', create: true, edit: false, secret: true, column: false };
}

function area(key: string, label: string, placeholder?: string): CatalogProductField {
  return { key, label, placeholder, type: 'textarea', create: true, edit: true, column: false };
}

function sel(key: string, label: string, options: string[]): CatalogProductField {
  return { key, label, type: 'select', options, create: true, edit: true, column: true };
}

function leaf(
  title: string,
  hint: string,
  submitLabel: string,
  fields: CatalogProductField[]
): CatalogProduct['leafCopy'][string] {
  return { title, hint, submitLabel, fields };
}

function product(
  id: string,
  resourceNoun: string,
  createTitle: string,
  honesty: string,
  fields: CatalogProductField[],
  leafCopy: CatalogProduct['leafCopy'],
  extra: Partial<Pick<CatalogProduct, 'deleteLabel' | 'emptyHint' | 'filterKeys'>> = {}
): CatalogProduct {
  const columns = fields.filter((field) => field.column !== false && !field.secret).map((field) => field.key);
  return {
    id,
    resourceNoun,
    createTitle,
    honesty: `${honesty} ${HONESTY}`,
    emptyHint: extra.emptyHint || `No ${resourceNoun} records on this account yet.`,
    deleteLabel: extra.deleteLabel || 'Delete',
    fields,
    columns,
    filterKeys: extra.filterKeys || columns.slice(0, 2),
    leafCopy,
  };
}

const SETTINGS_NOTE = 'Saved settings stay on this record until a dedicated backend reads them.';

export const CATALOG_PRODUCTS: Record<string, CatalogProduct> = {
  'custom-hostnames': product(
    'custom-hostnames',
    'hostname',
    'Attach hostname record',
    'Customer hostname records for Pages, CDN, or tunnels on this account. Certificate issuance stays unattached until a TLS backend is recorded.',
    [
      f('hostname', 'Hostname', 'app.example.com', { type: 'hostname' }),
      f('origin', 'Origin', 'origin.example.com'),
      sel('certificate', 'Certificate', ['none', 'pending', 'recorded']),
      f('environment', 'Environment', 'production'),
    ],
    {
      records: leaf('Hostname records', 'Stored hostname attachments on this account. Certificate state stays as a recorded field.', 'Save hostname', [
        f('hostname', 'Hostname', 'app.example.com', { type: 'hostname' }),
        f('origin', 'Origin', 'origin.example.com'),
      ]),
      hostnames: leaf('Hostname records', 'Stored hostname attachments on this account. Certificate state stays as a recorded field.', 'Save hostname', [
        f('hostname', 'Hostname', 'app.example.com', { type: 'hostname' }),
        f('origin', 'Origin', 'origin.example.com'),
      ]),
      certificates: leaf('Certificates', 'Certificate state is recorded after a DNS and TLS check. This desk does not mint a certificate.', 'Reload certificates', [
        sel('certificate', 'Certificate', ['none', 'pending', 'recorded']),
      ]),
      events: leaf('Hostname events', 'Desk writes for this hostname. Empty stays empty.', 'Reload events', []),
      settings: leaf('Hostname settings', SETTINGS_NOTE, 'Save settings', [
        sel('certificate', 'Certificate', ['none', 'pending', 'recorded']),
        f('environment', 'Environment', 'production'),
      ]),
    }
  ),
  logs: product(
    'logs',
    'dataset',
    'Record log dataset',
    'Stored request and worker log dataset records. Rows appear only after a writer records them.',
    [f('dataset', 'Dataset', 'worker-requests'), f('environment', 'Environment', 'production'), f('retention', 'Retention note', '7d')],
    {
      datasets: leaf('Datasets', 'Dataset name, environment, and retention stored on this record.', 'Save dataset', [
        f('dataset', 'Dataset', 'worker-requests'),
        f('retention', 'Retention note', '7d'),
      ]),
      query: leaf('Query logs', 'Stores the query text on this dataset. Log lines appear only after a writer records them.', 'Save query', [
        area('query', 'Query', 'status:error'),
      ]),
      tail: leaf('Live tail', 'Live tail stays Unavailable unless an API returns log lines.', 'Reload tail', []),
      alerts: leaf('Log alerts', 'Alert rule text stored on this dataset.', 'Save alert', [
        f('alertMatch', 'Match', 'status:error'),
        f('alertChannel', 'Channel', 'email'),
      ]),
      settings: leaf('Dataset settings', SETTINGS_NOTE, 'Save settings', [f('retention', 'Retention note', '7d')]),
    }
  ),
  traces: product(
    'traces',
    'trace set',
    'Record trace set',
    'Recorded request traces when a desk writes them. Duration and status stay blank until stored.',
    [f('service', 'Service', 'checkout'), f('traceId', 'Trace id', ''), f('statusNote', 'Status note', 'recorded')],
    {
      traces: leaf('Traces', 'Trace id and service stored on this record.', 'Save trace', [
        f('service', 'Service', 'checkout'),
        f('traceId', 'Trace id', ''),
      ]),
      spans: leaf('Spans', 'Span lookup stays empty until a writer records duration.', 'Save lookup', [
        f('traceId', 'Trace id', ''),
        area('query', 'Query', 'service:checkout'),
      ]),
      query: leaf('Find traces', 'Stores the lookup on this record. Empty stays empty.', 'Save lookup', [
        f('traceId', 'Trace id', ''),
        area('query', 'Query', 'service:checkout'),
      ]),
      alerts: leaf('Trace alerts', 'Alert rule stored on this trace set.', 'Save alert', [f('alertMatch', 'Match', 'status:error')]),
      settings: leaf('Trace settings', SETTINGS_NOTE, 'Save settings', [f('service', 'Service', 'checkout')]),
    }
  ),
  dashboards: product(
    'dashboards',
    'dashboard',
    'Save dashboard',
    'Saved observability views for this account. Widget values stay empty until you record them.',
    [f('widgets', 'Widgets', 'requests,errors'), area('layout', 'Layout notes', 'two-column'), f('refresh', 'Refresh note', 'manual')],
    {
      dashboards: leaf('Dashboards', 'Widget list and layout stored on this view.', 'Save dashboard', [
        f('widgets', 'Widgets', 'requests,errors'),
        area('layout', 'Layout notes', 'two-column'),
      ]),
      widgets: leaf('Widgets', 'Widget names stored on this view. Values stay empty until recorded.', 'Save widgets', [
        f('widgets', 'Widgets', 'requests,errors'),
      ]),
      query: leaf('Dashboard query', 'Stores the query used by this view.', 'Save query', [area('query', 'Query', '')]),
      alerts: leaf('Dashboard alerts', 'Alert rule stored on this dashboard.', 'Save alert', [f('alertMatch', 'Match', '')]),
      settings: leaf('Dashboard settings', SETTINGS_NOTE, 'Save settings', [f('refresh', 'Refresh note', 'manual')]),
    }
  ),
  'durable-objects': product(
    'durable-objects',
    'object class',
    'Record object class',
    'Named stateful object class records for this account. Object storage is inventory until a dedicated backend is attached.',
    [f('className', 'Class', 'Counter'), f('environment', 'Environment', 'production'), f('storageNote', 'Storage note', 'recorded')],
    {
      classes: leaf('Classes', 'Class names stored on this record.', 'Save class', [f('className', 'Class', 'Counter')]),
      objects: leaf('Objects', 'Object id and stored value for this class. Empty stays empty.', 'Save object', [
        f('objectId', 'Object id', 'user-1'),
        area('objectValue', 'Value', ''),
      ]),
      storage: leaf('Storage', 'Key/value state stored on this class record.', 'Save storage', [
        f('storageKey', 'Key', 'count'),
        area('storageValue', 'Value', ''),
      ]),
      alarms: leaf('Alarms', 'Alarm schedule note stored on this class record.', 'Record alarm', [
        f('alarmAt', 'Alarm note', 'manual'),
      ]),
      settings: leaf('Class settings', SETTINGS_NOTE, 'Save settings', [f('environment', 'Environment', 'production')]),
    }
  ),
  workflows: product(
    'workflows',
    'workflow',
    'Record workflow',
    'Multi-step workflow definitions and instance records. Runs are recorded on this desk.',
    [f('environment', 'Environment', 'production'), area('definition', 'Definition', 'step-1 -> step-2'), f('stateNote', 'State', 'recorded')],
    {
      definitions: leaf('Definitions', 'Workflow definition stored on this record.', 'Save definition', [
        area('definition', 'Definition', 'step-1 -> step-2'),
      ]),
      instances: leaf('Instances', 'Records a run note on this workflow. Empty stays empty until you record one.', 'Record instance', [
        f('instanceNote', 'Instance note', 'manual'),
      ]),
      logs: leaf('Workflow logs', 'Desk writes for this workflow.', 'Reload logs', []),
      settings: leaf('Workflow settings', SETTINGS_NOTE, 'Save settings', [f('environment', 'Environment', 'production')]),
    }
  ),
  'browser-run': product(
    'browser-run',
    'session plan',
    'Record browser session',
    'Headless browser session records. This desk stores the session plan on this account.',
    [f('startUrl', 'Start URL', 'https://example.com', { type: 'url' }), f('environment', 'Environment', 'production'), f('sessionNote', 'Session', '')],
    {
      sessions: leaf('Sessions', 'Records a session note against this plan.', 'Record session', [
        f('startUrl', 'Start URL', 'https://example.com', { type: 'url' }),
        f('sessionNote', 'Session note', 'manual'),
      ]),
      logs: leaf('Session logs', 'Desk writes for this session plan.', 'Reload logs', []),
      settings: leaf('Session settings', SETTINGS_NOTE, 'Save settings', [f('environment', 'Environment', 'production')]),
    }
  ),
  sandboxes: product(
    'sandboxes',
    'sandbox',
    'Record sandbox',
    'Isolated execution records. Runtime labels are stored notes on this deployment.',
    [f('runtimeLabel', 'Runtime label', 'recorded'), f('environment', 'Environment', 'production'), area('notes', 'Notes', '')],
    {
      runtimes: leaf('Runtimes', 'Runtime label stored on this sandbox. Deploy records the note only.', 'Record runtime', [
        f('runtimeLabel', 'Runtime label', 'recorded'),
      ]),
      logs: leaf('Sandbox logs', 'Desk writes for this sandbox.', 'Reload logs', []),
      settings: leaf('Sandbox settings', SETTINGS_NOTE, 'Save settings', [f('environment', 'Environment', 'production')]),
    }
  ),
  'workers-ai': product(
    'workers-ai',
    'model binding',
    'Record model binding',
    'Model catalog and inference request records. Completions stay unattached until a gateway probe is recorded elsewhere.',
    [f('model', 'Model', 'recorded-model'), f('environment', 'Environment', 'production'), area('promptNote', 'Prompt note', '')],
    {
      models: leaf('Models', 'Model name stored on this binding.', 'Save model', [f('model', 'Model', 'recorded-model')]),
      playground: leaf('Playground', 'Stores the prompt note and records a run on this binding. Completions appear only when a gateway writes them.', 'Record run', [
        area('promptNote', 'Prompt', ''),
      ]),
      logs: leaf('Inference logs', 'Desk writes for this binding.', 'Reload logs', []),
      settings: leaf('Model settings', SETTINGS_NOTE, 'Save settings', [f('environment', 'Environment', 'production')]),
    }
  ),
  'ai-search': product(
    'ai-search',
    'index',
    'Record retrieval index',
    'Retrieval indexes recorded for this account. Document counts stay empty until you store them.',
    [f('source', 'Source', 'docs'), f('environment', 'Environment', 'production'), f('documents', 'Documents note', '')],
    {
      indexes: leaf('Indexes', 'Index source stored on this record.', 'Save index', [f('source', 'Source', 'docs')]),
      query: leaf('Query index', 'Stores the query text. Hits are not invented.', 'Save query', [area('query', 'Query', '')]),
      settings: leaf('Index settings', SETTINGS_NOTE, 'Save settings', [f('environment', 'Environment', 'production')]),
    }
  ),
  vectorize: product(
    'vectorize',
    'vector index',
    'Record vector index',
    'Vector index inventory. Dimensions and metric are stored fields; vector counts stay empty until recorded.',
    [f('dimensions', 'Dimensions', '768', { type: 'number' }), sel('metric', 'Metric', ['cosine', 'euclidean', 'dot']), f('vectors', 'Vectors note', '')],
    {
      indexes: leaf('Indexes', 'Index shape stored on this record.', 'Save index', [
        f('dimensions', 'Dimensions', '768', { type: 'number' }),
        sel('metric', 'Metric', ['cosine', 'euclidean', 'dot']),
      ]),
      query: leaf('Query vectors', 'Stores the query text. Neighbor lists are not invented.', 'Save query', [area('query', 'Query', '')]),
      settings: leaf('Index settings', SETTINGS_NOTE, 'Save settings', [sel('metric', 'Metric', ['cosine', 'euclidean', 'dot'])]),
    }
  ),
  agents: product(
    'agents',
    'agent',
    'Record agent',
    'Agent definitions and session records. Tools and sessions stay on this record until a dedicated backend is attached.',
    [f('environment', 'Environment', 'production'), area('instructions', 'Instructions', ''), f('tools', 'Tools', '')],
    {
      tools: leaf('Tools', 'Tool list stored on this agent.', 'Save tools', [f('tools', 'Tools', 'search,mail')]),
      sessions: leaf('Sessions', 'Records a session note. Empty stays empty.', 'Record session', [f('sessionNote', 'Session note', 'manual')]),
      logs: leaf('Agent logs', 'Desk writes for this agent.', 'Reload logs', []),
      settings: leaf('Agent settings', SETTINGS_NOTE, 'Save settings', [area('instructions', 'Instructions', '')]),
    }
  ),
  secrets: product(
    'secrets',
    'secret',
    'Store secret',
    'Named secrets. Values are write-only after save. The desk stores a hash, not the plaintext.',
    [f('environment', 'Environment', 'production'), secretField('value', 'Secret value', ''), f('version', 'Version', '1')],
    {
      objects: leaf('Secret versions', 'Version note stored on this secret. The value stays write-only.', 'Save version', [
        f('version', 'Version', '1'),
      ]),
      versions: leaf('Versions', 'Version note stored on this secret. The value stays write-only.', 'Reload versions', [
        f('version', 'Version', '1'),
      ]),
      metrics: leaf('Secret events', 'Desk writes for this secret. Values are not shown.', 'Reload events', []),
      settings: leaf('Secret settings', 'Rotate by deleting and creating a new secret. After create, the desk keeps a hash.', 'Save settings', [
        f('environment', 'Environment', 'production'),
        f('version', 'Version', '1'),
      ]),
    },
    { deleteLabel: 'Revoke' }
  ),
  pipelines: product(
    'pipelines',
    'pipeline',
    'Record pipeline',
    'Ingest pipeline records. Source and sink are stored labels until a dedicated backend is attached.',
    [f('source', 'Source', 'https-ingest'), f('sink', 'Sink', 'catalog'), sel('pipelineStatus', 'Pipeline status', ['recorded', 'paused'])],
    {
      objects: leaf('Pipeline state', 'Stores a state key and value on this pipeline.', 'Save state', [
        f('stateKey', 'State key', 'cursor'),
        area('stateValue', 'State value', ''),
      ]),
      pipelines: leaf('Pipelines', 'Source and sink stored on this pipeline.', 'Save pipeline', [
        f('source', 'Source', 'https-ingest'),
        f('sink', 'Sink', 'catalog'),
      ]),
      sources: leaf('Sources', 'Source store stored on this pipeline.', 'Save source', [f('source', 'Source', 'https-ingest')]),
      sinks: leaf('Sinks', 'Sink store stored on this pipeline.', 'Save sink', [f('sink', 'Sink', 'catalog')]),
      runs: leaf('Pipeline runs', 'Desk writes and copy runs for this pipeline.', 'Reload runs', []),
      metrics: leaf('Pipeline events', 'Desk writes for this pipeline.', 'Reload events', []),
      settings: leaf('Pipeline settings', SETTINGS_NOTE, 'Save settings', [
        f('source', 'Source', 'https-ingest'),
        f('sink', 'Sink', 'catalog'),
      ]),
    }
  ),
  artifacts: product(
    'artifacts',
    'artifact',
    'Record artifact',
    'Versioned artifact records. Size stays empty until you store it.',
    [f('revisionLabel', 'Revision', '1'), f('contentType', 'Content type', 'application/octet-stream'), f('sizeNote', 'Size note', '')],
    {
      objects: leaf('Artifact body', 'Stores a revision payload note on this artifact.', 'Save revision', [
        f('revisionLabel', 'Revision', '1'),
        area('artifactBody', 'Body note', ''),
      ]),
      packages: leaf('Packages', 'Artifact name and revision stored on this account.', 'Save package', [
        f('revisionLabel', 'Revision', '1'),
      ]),
      versions: leaf('Versions', 'Stores a revision payload note on this artifact.', 'Save revision', [
        f('revisionLabel', 'Revision', '1'),
        area('artifactBody', 'Body note', ''),
      ]),
      events: leaf('Artifact events', 'Desk writes for this artifact.', 'Reload events', []),
      metrics: leaf('Artifact events', 'Desk writes for this artifact.', 'Reload events', []),
      settings: leaf('Artifact settings', SETTINGS_NOTE, 'Save settings', [f('contentType', 'Content type', '')]),
    }
  ),
  d1: product(
    'd1',
    'SQL database',
    'Record SQL database',
    'Account SQL database records for this deployment. The query runner stays unattached until a host is recorded.',
    [sel('engine', 'Engine', ['sqlite', 'recorded']), f('environment', 'Environment', 'production'), f('hostNote', 'Host note', '')],
    {
      tables: leaf('Tables', 'Table names recorded after a query. Empty stays empty.', 'Reload tables', []),
      query: leaf('Query', 'Stores the SQL text on this database. Results are not invented.', 'Save query', [
        area('query', 'SQL', 'select 1'),
      ]),
      metrics: leaf('Database events', 'Desk writes for this database.', 'Reload events', []),
      settings: leaf('Database settings', SETTINGS_NOTE, 'Save settings', [
        sel('engine', 'Engine', ['sqlite', 'recorded']),
        f('hostNote', 'Host note', ''),
      ]),
    }
  ),
  hyperdrive: product(
    'hyperdrive',
    'accelerator',
    'Record accelerator',
    'Database acceleration configs pointing at a recorded origin. Pooling stays inventory until a backend is attached.',
    [
      f('originHost', 'Origin host', 'db.example.com', { type: 'hostname' }),
      f('originPort', 'Origin port', '5432', { type: 'number' }),
      f('database', 'Database', 'app'),
    ],
    {
      origins: leaf('Origins', 'Origin host, port, and database stored on this config.', 'Save origin', [
        f('originHost', 'Origin host', 'db.example.com', { type: 'hostname' }),
        f('database', 'Database', 'app'),
      ]),
      query: leaf('Origin check', 'Stores a query note against the recorded origin.', 'Save query', [area('query', 'Query', '')]),
      events: leaf('Accelerator events', 'Desk writes for this config.', 'Reload events', []),
      metrics: leaf('Accelerator events', 'Desk writes for this config.', 'Reload events', []),
      settings: leaf('Accelerator settings', SETTINGS_NOTE, 'Save settings', [
        f('originHost', 'Origin host', 'db.example.com', { type: 'hostname' }),
        f('database', 'Database', 'app'),
      ]),
    }
  ),
  images: product(
    'images',
    'image bucket',
    'Record image bucket',
    'Image bucket and transformation records. Delivery URLs stay unattached until a dedicated backend is recorded.',
    [f('variants', 'Variants', 'thumb,hero'), f('environment', 'Environment', 'production'), f('formatNote', 'Format note', '')],
    {
      library: leaf('Library', 'Image name and stored original on this account.', 'Save image', [f('environment', 'Environment', 'production')]),
      variants: leaf('Variants', 'Variant list stored on this image.', 'Save variants', [f('variants', 'Variants', 'thumb,hero')]),
      transforms: leaf('Transforms', 'Transform settings stored on this image. Delivery URLs stay unattached until recorded.', 'Save transform', [
        f('formatNote', 'Format note', ''),
      ]),
      events: leaf('Image events', 'Desk writes for this image.', 'Reload events', []),
      deployments: leaf('Variants', 'Variant list stored on this bucket.', 'Save variants', [f('variants', 'Variants', 'thumb,hero')]),
      metrics: leaf('Image events', 'Desk writes for this bucket.', 'Reload events', []),
      logs: leaf('Image logs', 'Desk writes for this bucket.', 'Reload logs', []),
      bindings: leaf('Bindings', 'Binding note stored on this bucket.', 'Save binding', [f('binding', 'Binding', '')]),
      triggers: leaf('Triggers', 'Trigger note stored on this bucket.', 'Record trigger', [f('triggerNote', 'Trigger', '')]),
      settings: leaf('Image settings', SETTINGS_NOTE, 'Save settings', [f('environment', 'Environment', 'production')]),
    }
  ),
  stream: product(
    'stream',
    'video asset',
    'Record video asset',
    'Video asset records. Duration stays empty until you store it. Playback stays unattached on this desk.',
    [f('sourceUrl', 'Source URL', 'https://example.com/video.mp4', { type: 'url' }), f('duration', 'Duration note', ''), f('environment', 'Environment', 'production')],
    {
      videos: leaf('Videos', 'Source URL stored on this asset.', 'Save source', [
        f('sourceUrl', 'Source URL', '', { type: 'url' }),
      ]),
      uploads: leaf('Uploads', 'Media file stored on this asset.', 'Save upload', [
        f('sourceUrl', 'Source URL', '', { type: 'url' }),
      ]),
      playback: leaf('Playback', 'Playback uses the uploaded file on this deployment.', 'Reload playback', []),
      events: leaf('Stream events', 'Desk writes for this asset.', 'Reload events', []),
      deployments: leaf('Asset source', 'Source URL stored on this asset.', 'Save source', [
        f('sourceUrl', 'Source URL', '', { type: 'url' }),
      ]),
      metrics: leaf('Stream events', 'Desk writes for this asset.', 'Reload events', []),
      logs: leaf('Stream logs', 'Desk writes for this asset.', 'Reload logs', []),
      bindings: leaf('Bindings', 'Binding note stored on this asset.', 'Save binding', [f('binding', 'Binding', '')]),
      triggers: leaf('Triggers', 'Trigger note stored on this asset.', 'Record trigger', [f('triggerNote', 'Trigger', '')]),
      settings: leaf('Stream settings', SETTINGS_NOTE, 'Save settings', [f('duration', 'Duration note', '')]),
    }
  ),
  gateway: product(
    'gateway',
    'gateway policy',
    'Record gateway policy',
    'DNS, HTTP, and network inspection policy records. Hits stay empty until a writer records them.',
    [sel('policyMode', 'Mode', ['dns', 'http', 'network']), f('match', 'Match', 'example.com'), f('actionNote', 'Action', 'record')],
    {
      dns: leaf('DNS policies', 'DNS match and action stored on this policy. Matching block policies reject /c/ and /w/.', 'Save DNS policy', [
        f('match', 'Match', 'example.com'),
        f('actionNote', 'Action', 'record'),
      ]),
      http: leaf('HTTP policies', 'HTTP match and action stored on this policy. Matching block policies reject /c/ and /w/.', 'Save HTTP policy', [
        f('match', 'Match', '/admin'),
        f('actionNote', 'Action', 'record'),
      ]),
      network: leaf('Network policies', 'Network match and action stored on this policy. This is not a firewall appliance.', 'Save network policy', [
        f('match', 'Match', 'example.com'),
        f('actionNote', 'Action', 'record'),
      ]),
      policies: leaf('Policies', 'Match and action stored on this policy.', 'Save policy', [
        f('match', 'Match', 'example.com'),
        f('actionNote', 'Action', 'record'),
      ]),
      logs: leaf('Gateway logs', 'Desk writes for this policy.', 'Reload logs', []),
      settings: leaf('Gateway settings', SETTINGS_NOTE, 'Save settings', [sel('policyMode', 'Mode', ['dns', 'http', 'network'])]),
    }
  ),
  dex: product(
    'dex',
    'experience test',
    'Record experience test',
    'Device and path test records. Last-test values stay empty until you record a test.',
    [f('target', 'Target', 'https://example.com', { type: 'url' }), sel('testKind', 'Test', ['http', 'dns', 'path']), f('lastTest', 'Last test note', '')],
    {
      policies: leaf('Test policy', 'Target and test kind stored on this record.', 'Save test', [
        f('target', 'Target', '', { type: 'url' }),
        sel('testKind', 'Test', ['http', 'dns', 'path']),
      ]),
      tests: leaf('Tests', 'Target and test kind stored on this record.', 'Save test', [
        f('target', 'Target', '', { type: 'url' }),
        sel('testKind', 'Test', ['http', 'dns', 'path']),
      ]),
      results: leaf('Results', 'Desk writes for this test. Empty stays empty.', 'Reload results', []),
      logs: leaf('Test logs', 'Desk writes for this test.', 'Reload logs', []),
      settings: leaf('Test settings', SETTINGS_NOTE, 'Save settings', [f('target', 'Target', '', { type: 'url' })]),
    }
  ),
  casb: product(
    'casb',
    'SaaS scan',
    'Record SaaS scan',
    'SaaS scan findings recorded for this account. Findings stay empty until you store them.',
    [f('app', 'App', 'mail'), f('finding', 'Finding', ''), sel('severity', 'Severity', ['low', 'medium', 'high'])],
    {
      policies: leaf('Scan policy', 'App and finding stored on this record.', 'Save finding', [
        f('app', 'App', 'mail'),
        f('finding', 'Finding', ''),
      ]),
      scans: leaf('Scans', 'App and finding stored on this record.', 'Save finding', [
        f('app', 'App', 'mail'),
        f('finding', 'Finding', ''),
      ]),
      findings: leaf('Findings', 'Desk writes for this scan. Empty stays empty.', 'Reload findings', []),
      logs: leaf('Scan logs', 'Desk writes for this scan.', 'Reload logs', []),
      settings: leaf('Scan settings', SETTINGS_NOTE, 'Save settings', [sel('severity', 'Severity', ['low', 'medium', 'high'])]),
    }
  ),
  dlp: product(
    'dlp',
    'DLP profile',
    'Record DLP profile',
    'DLP profile records. Match counts stay empty until you store them.',
    [f('profile', 'Profile', 'pii'), f('match', 'Match', ''), f('actionNote', 'Action', 'record')],
    {
      policies: leaf('DLP policy', 'Profile match stored on this record.', 'Save profile', [
        f('profile', 'Profile', 'pii'),
        f('match', 'Match', ''),
      ]),
      profiles: leaf('Profiles', 'Profile match stored on this record.', 'Save profile', [
        f('profile', 'Profile', 'pii'),
        f('match', 'Match', ''),
      ]),
      matches: leaf('Matches', 'Desk writes for this profile. Empty stays empty.', 'Reload matches', []),
      logs: leaf('DLP logs', 'Desk writes for this profile.', 'Reload logs', []),
      settings: leaf('DLP settings', SETTINGS_NOTE, 'Save settings', [f('actionNote', 'Action', 'record')]),
    }
  ),
  'browser-isolation': product(
    'browser-isolation',
    'isolation policy',
    'Record isolation policy',
    'Isolation policy records stored on this account until a dedicated backend is attached.',
    [f('policy', 'Policy', 'default'), f('match', 'Match', ''), sel('isolationStatus', 'Status', ['recorded', 'disabled'])],
    {
      policies: leaf('Isolation policy', 'Match stored on this policy.', 'Save policy', [f('match', 'Match', '')]),
      sessions: leaf('Sessions', 'Desk writes for this policy. Empty stays empty.', 'Reload sessions', []),
      logs: leaf('Isolation logs', 'Desk writes for this policy.', 'Reload logs', []),
      settings: leaf('Isolation settings', SETTINGS_NOTE, 'Save settings', [f('policy', 'Policy', 'default')]),
    }
  ),
  'load-balancing': product(
    'load-balancing',
    'origin pool',
    'Record origin pool',
    'Origin pool and health-check records. Health stays blank until you record a check on this deployment.',
    [
      f('hostname', 'Hostname', 'app.example.com', { type: 'hostname' }),
      f('pool', 'Pool', 'origin-a,origin-b'),
      f('healthPath', 'Health path', '/health'),
    ],
    {
      pools: leaf('Pools', 'Hostname and origin pool stored on this record.', 'Save pool', [
        f('hostname', 'Hostname', '', { type: 'hostname' }),
        f('pool', 'Pool', ''),
      ]),
      origins: leaf('Origins', 'Origin hosts stored on this pool.', 'Save origins', [f('pool', 'Pool', '')]),
      monitors: leaf('Monitors', 'Health path stored on this pool. Probe results stay empty until stored.', 'Save monitor', [
        f('healthPath', 'Health path', '/health'),
      ]),
      routes: leaf('Pool routes', 'Hostname and pool stored on this record.', 'Save route', [
        f('hostname', 'Hostname', '', { type: 'hostname' }),
        f('pool', 'Pool', ''),
      ]),
      health: leaf('Health', 'Records a health-check timestamp on this pool. Probe results stay empty until stored.', 'Record health', [
        f('healthPath', 'Health path', '/health'),
        f('healthNote', 'Health note', 'recorded'),
      ]),
      settings: leaf('Pool settings', SETTINGS_NOTE, 'Save settings', [f('pool', 'Pool', '')]),
    }
  ),
  spectrum: product(
    'spectrum',
    'TCP/UDP app',
    'Record Spectrum app',
    'TCP or UDP application records. Port and origin are stored fields on this deployment.',
    [sel('protocol', 'Protocol', ['tcp', 'udp']), f('port', 'Port', '443', { type: 'number' }), f('origin', 'Origin', 'origin.example.com:443')],
    {
      applications: leaf('Applications', 'Protocol, port, and origin stored on this app.', 'Save application', [
        sel('protocol', 'Protocol', ['tcp', 'udp']),
        f('port', 'Port', '443', { type: 'number' }),
        f('origin', 'Origin', ''),
      ]),
      origins: leaf('Origins', 'Port and origin stored on this record.', 'Save origin', [
        f('port', 'Port', '443', { type: 'number' }),
        f('origin', 'Origin', ''),
      ]),
      routes: leaf('App routes', 'Port and origin stored on this record.', 'Save route', [
        f('port', 'Port', '443', { type: 'number' }),
        f('origin', 'Origin', ''),
      ]),
      health: leaf('Health', 'Records a health note on this app.', 'Record health', [f('healthNote', 'Health note', 'recorded')]),
      settings: leaf('App settings', SETTINGS_NOTE, 'Save settings', [sel('protocol', 'Protocol', ['tcp', 'udp'])]),
    }
  ),
  wan: product(
    'wan',
    'WAN site',
    'Record WAN site',
    'Site and route records for private connectivity on this account.',
    [f('site', 'Site', 'office'), f('cidr', 'CIDR', '10.0.0.0/24'), f('routes', 'Routes', '')],
    {
      sites: leaf('Sites', 'Site name and CIDR stored on this record.', 'Save site', [
        f('site', 'Site', 'office'),
        f('cidr', 'CIDR', '10.0.0.0/24'),
      ]),
      routes: leaf('Site routes', 'CIDR and routes stored on this site.', 'Save route', [
        f('cidr', 'CIDR', '10.0.0.0/24'),
        f('routes', 'Routes', ''),
      ]),
      health: leaf('Health', 'Records a health note on this site.', 'Record health', [f('healthNote', 'Health note', 'recorded')]),
      settings: leaf('Site settings', SETTINGS_NOTE, 'Save settings', [f('site', 'Site', 'office')]),
    }
  ),
  'network-routes': product(
    'network-routes',
    'route',
    'Record route',
    'Published path routes for tunnels and origins. Paths are stored on this account.',
    [f('path', 'Path', '/api'), f('origin', 'Origin', 'origin.example.com'), f('hostname', 'Hostname', '', { type: 'hostname' })],
    {
      routes: leaf('Routes', 'Path and origin stored on this record.', 'Save route', [
        f('path', 'Path', '/api'),
        f('origin', 'Origin', ''),
      ]),
      origins: leaf('Origins', 'Origin stored on this route.', 'Save origin', [f('origin', 'Origin', '')]),
      health: leaf('Health', 'Records a health note on this route.', 'Record health', [f('healthNote', 'Health note', 'recorded')]),
      settings: leaf('Route settings', SETTINGS_NOTE, 'Save settings', [f('hostname', 'Hostname', '', { type: 'hostname' })]),
    }
  ),
  ddos: product(
    'ddos',
    'availability policy',
    'Record availability policy',
    'Availability policy records stored on this deployment.',
    [f('hostname', 'Hostname', 'app.example.com', { type: 'hostname' }), sel('mode', 'Mode', ['record', 'detect']), f('statusNote', 'Status', 'recorded')],
    {
      policies: leaf('Availability policies', 'Mode stored on this policy.', 'Save policy', [sel('mode', 'Mode', ['record', 'detect'])]),
      rules: leaf('Availability rules', 'Mode stored on this policy.', 'Save rule', [sel('mode', 'Mode', ['record', 'detect'])]),
      events: leaf('Availability events', 'Desk writes for this policy.', 'Reload events', []),
      settings: leaf('Policy settings', SETTINGS_NOTE, 'Save settings', [f('hostname', 'Hostname', '', { type: 'hostname' })]),
    }
  ),
  bots: product(
    'bots',
    'bot policy',
    'Record bot policy',
    'Bot policy records. Scores stay empty until you store them.',
    [f('hostname', 'Hostname', 'app.example.com', { type: 'hostname' }), sel('mode', 'Mode', ['record', 'challenge']), f('statusNote', 'Status', 'recorded')],
    {
      policies: leaf('Bot policies', 'Mode stored on this policy.', 'Save policy', [sel('mode', 'Mode', ['record', 'challenge'])]),
      rules: leaf('Bot rules', 'Mode stored on this policy.', 'Save rule', [sel('mode', 'Mode', ['record', 'challenge'])]),
      events: leaf('Bot events', 'Desk writes for this policy.', 'Reload events', []),
      settings: leaf('Bot settings', SETTINGS_NOTE, 'Save settings', [f('hostname', 'Hostname', '', { type: 'hostname' })]),
    }
  ),
  turnstile: product(
    'turnstile',
    'widget',
    'Record challenge widget',
    'Challenge widget records. A site key is issued on create. The secret is stored as a hash.',
    [f('hostname', 'Hostname', 'app.example.com', { type: 'hostname' }), sel('widgetMode', 'Widget mode', ['managed', 'non-interactive']), f('siteKey', 'Site key', '', { create: false, edit: false })],
    {
      widgets: leaf('Widgets', 'Hostname and mode stored on this widget. Site key is issued at create.', 'Save widget', [
        f('hostname', 'Hostname', '', { type: 'hostname' }),
        sel('widgetMode', 'Widget mode', ['managed', 'non-interactive']),
      ]),
      analytics: leaf('Widget events', 'Desk writes for this widget. Challenge counts stay empty until recorded.', 'Reload events', []),
      settings: leaf('Widget settings', SETTINGS_NOTE, 'Save settings', [sel('widgetMode', 'Widget mode', ['managed', 'non-interactive'])]),
    }
  ),
  ssl: product(
    'ssl',
    'certificate',
    'Record certificate',
    'Certificate records for hostnames on this account. Issuer and expiry come from a live TLS handshake. Catalog does not mint certificates.',
    [f('hostname', 'Hostname', 'app.example.com', { type: 'hostname' }), f('note', 'Note', 'optional label')],
    {
      certificates: leaf('Certificates', 'Probe the attached hostname. Issuer and expiry stay empty until a handshake succeeds.', 'Probe certificate', [
        f('hostname', 'Hostname', 'app.example.com', { type: 'hostname' }),
      ]),
      hosts: leaf('Hostnames', 'Attaches a hostname to this certificate record. Certificate status returns to pending until the next handshake.', 'Attach hostname', [
        f('hostname', 'Hostname', 'app.example.com', { type: 'hostname' }),
      ]),
      settings: leaf('Certificate settings', 'Enable or disable the catalog record. TLS termination is not changed from this desk.', 'Save settings', [
        f('note', 'Note', 'optional label'),
      ]),
    }
  ),
  'page-shield': product(
    'page-shield',
    'script inventory',
    'Record script inventory',
    'Client-side script inventory. Last scan stays empty until you store it.',
    [f('hostname', 'Hostname', 'app.example.com', { type: 'hostname' }), f('scripts', 'Scripts', ''), f('lastScan', 'Last scan note', '')],
    {
      scripts: leaf('Scripts', 'Script hosts stored on this inventory.', 'Save scripts', [f('scripts', 'Scripts', '')]),
      rules: leaf('Script rules', 'Script hosts stored on this inventory.', 'Save rule', [f('scripts', 'Scripts', '')]),
      events: leaf('Scan events', 'Desk writes for this inventory.', 'Reload events', []),
      settings: leaf('Inventory settings', SETTINGS_NOTE, 'Save settings', [f('hostname', 'Hostname', '', { type: 'hostname' })]),
    }
  ),
  'api-shield': product(
    'api-shield',
    'API schema',
    'Record API schema',
    'API schema and endpoint records. Endpoint counts stay as stored notes.',
    [f('hostname', 'Hostname', 'api.example.com', { type: 'hostname' }), area('schema', 'Schema', ''), f('endpoints', 'Endpoints note', '')],
    {
      endpoints: leaf('Endpoints', 'Endpoint notes stored on this schema.', 'Save endpoints', [f('endpoints', 'Endpoints note', '')]),
      schema: leaf('Schema', 'Schema stored on this record.', 'Save schema', [area('schema', 'Schema', '')]),
      rules: leaf('Schema rules', 'Schema stored on this record.', 'Save schema', [area('schema', 'Schema', '')]),
      events: leaf('API events', 'Desk writes for this schema.', 'Reload events', []),
      settings: leaf('Schema settings', SETTINGS_NOTE, 'Save settings', [f('hostname', 'Hostname', '', { type: 'hostname' })]),
    }
  ),
  'rate-limiting': product(
    'rate-limiting',
    'rate-limit rule',
    'Record rate-limit rule',
    'Rate-limit rule records. Threshold and action are stored on this account.',
    [f('threshold', 'Threshold', '100', { type: 'number' }), f('window', 'Window', '60s'), sel('limitAction', 'Action', ['record', 'challenge', 'block'])],
    {
      rules: leaf('Rate-limit rules', 'Threshold and action stored on this rule.', 'Save rule', [
        f('threshold', 'Threshold', '100', { type: 'number' }),
        sel('limitAction', 'Action', ['record', 'challenge', 'block']),
      ]),
      events: leaf('Limit events', 'Desk writes for this rule.', 'Reload events', []),
      settings: leaf('Rule settings', SETTINGS_NOTE, 'Save settings', [f('window', 'Window', '60s')]),
    }
  ),
  'security-center': product(
    'security-center',
    'finding',
    'Record finding',
    'Account security findings. Severity is a stored label.',
    [sel('severity', 'Severity', ['low', 'medium', 'high']), f('finding', 'Finding', ''), sel('findingStatus', 'Status', ['open', 'recorded', 'closed'])],
    {
      findings: leaf('Findings', 'Finding text stored on this record.', 'Save finding', [f('finding', 'Finding', '')]),
      rules: leaf('Finding rules', 'Finding text stored on this record.', 'Save finding', [f('finding', 'Finding', '')]),
      events: leaf('Finding events', 'Desk writes for this finding.', 'Reload events', []),
      settings: leaf('Finding settings', SETTINGS_NOTE, 'Save settings', [sel('findingStatus', 'Status', ['open', 'recorded', 'closed'])]),
    }
  ),
  'abuse-reports': product(
    'abuse-reports',
    'abuse report',
    'Record abuse report',
    'Reports filed against or by this account. Review status stays as stored.',
    [f('hostname', 'Hostname', '', { type: 'hostname' }), sel('reportType', 'Type', ['spam', 'malware', 'copyright', 'other']), area('detail', 'Detail', '')],
    {
      reports: leaf('Reports', 'Type and detail stored on this report.', 'Save report', [
        sel('reportType', 'Type', ['spam', 'malware', 'copyright', 'other']),
        area('detail', 'Detail', ''),
      ]),
      review: leaf('Review', 'Type and detail stored on this report.', 'Save review', [
        sel('reportType', 'Type', ['spam', 'malware', 'copyright', 'other']),
        area('detail', 'Detail', ''),
      ]),
      rules: leaf('Report fields', 'Type and detail stored on this report.', 'Save report', [
        sel('reportType', 'Type', ['spam', 'malware', 'copyright', 'other']),
        area('detail', 'Detail', ''),
      ]),
      events: leaf('Report events', 'Desk writes for this report.', 'Reload events', []),
      settings: leaf('Report settings', SETTINGS_NOTE, 'Save settings', [f('hostname', 'Hostname', '', { type: 'hostname' })]),
    }
  ),
  'abuse-submit': product(
    'abuse-submit',
    'submission',
    'Submit abuse report',
    'File a new abuse report for staff review. Submission stores the record on this account.',
    [f('hostname', 'Hostname', '', { type: 'hostname' }), sel('reportType', 'Type', ['spam', 'malware', 'copyright', 'other']), area('detail', 'Detail', '')],
    {
      submit: leaf('Submit', 'Type and detail stored on this submission.', 'Save submission', [
        sel('reportType', 'Type', ['spam', 'malware', 'copyright', 'other']),
        area('detail', 'Detail', ''),
      ]),
      rules: leaf('Submission fields', 'Type and detail stored on this submission.', 'Save submission', [
        sel('reportType', 'Type', ['spam', 'malware', 'copyright', 'other']),
        area('detail', 'Detail', ''),
      ]),
      events: leaf('Submission events', 'Desk writes for this submission.', 'Reload events', []),
      settings: leaf('Submission settings', SETTINGS_NOTE, 'Save settings', [f('hostname', 'Hostname', '', { type: 'hostname' })]),
    }
  ),
  'abuse-mitigations': product(
    'abuse-mitigations',
    'mitigation',
    'Record mitigation',
    'Mitigation records and review requests. Actions are stored notes until staff review.',
    [sel('mitigationAction', 'Action', ['record', 'review', 'hold']), f('review', 'Review note', ''), f('target', 'Target', '')],
    {
      mitigations: leaf('Mitigations', 'Action stored on this mitigation.', 'Save mitigation', [
        sel('mitigationAction', 'Action', ['record', 'review', 'hold']),
      ]),
      review: leaf('Review', 'Review note stored on this mitigation.', 'Save review', [f('review', 'Review note', '')]),
      rules: leaf('Mitigation rules', 'Action stored on this mitigation.', 'Save mitigation', [
        sel('mitigationAction', 'Action', ['record', 'review', 'hold']),
      ]),
      events: leaf('Mitigation events', 'Desk writes for this mitigation.', 'Reload events', []),
      settings: leaf('Mitigation settings', SETTINGS_NOTE, 'Save settings', [f('review', 'Review note', '')]),
    }
  ),
  'abuse-notifications': product(
    'abuse-notifications',
    'alert target',
    'Record abuse alert',
    'Alert targets for new abuse reports. Delivery stays unattached until a channel is recorded.',
    [sel('channel', 'Channel', ['email', 'webhook', 'portal']), f('target', 'Target', ''), sel('enabled', 'Enabled', ['yes', 'no'])],
    {
      targets: leaf('Targets', 'Channel and target stored on this alert.', 'Save target', [
        sel('channel', 'Channel', ['email', 'webhook', 'portal']),
        f('target', 'Target', ''),
      ]),
      rules: leaf('Alert rules', 'Channel and target stored on this alert.', 'Save alert', [
        sel('channel', 'Channel', ['email', 'webhook', 'portal']),
        f('target', 'Target', ''),
      ]),
      events: leaf('Alert events', 'Desk writes for this alert.', 'Reload events', []),
      settings: leaf('Alert settings', SETTINGS_NOTE, 'Save settings', [sel('enabled', 'Enabled', ['yes', 'no'])]),
    }
  ),
  'monetization-gateway': product(
    'monetization-gateway',
    'paid gateway',
    'Record paid gateway',
    'Paid-access gateway records for APIs and sites. Price is a stored label on this account.',
    [f('hostname', 'Hostname', '', { type: 'hostname' }), f('priceNote', 'Price note', ''), sel('gatewayStatus', 'Status', ['recorded', 'disabled'])],
    {
      gateways: leaf('Gateways', 'Hostname and price note stored on this gateway.', 'Save gateway', [
        f('hostname', 'Hostname', '', { type: 'hostname' }),
        f('priceNote', 'Price note', ''),
      ]),
      records: leaf('Gateway records', 'Hostname and price note stored on this gateway.', 'Save gateway', [
        f('hostname', 'Hostname', '', { type: 'hostname' }),
        f('priceNote', 'Price note', ''),
      ]),
      events: leaf('Gateway events', 'Desk writes for this gateway.', 'Reload events', []),
      settings: leaf('Gateway settings', SETTINGS_NOTE, 'Save settings', [sel('gatewayStatus', 'Status', ['recorded', 'disabled'])]),
    }
  ),
  'monetization-policies': product(
    'monetization-policies',
    'payment policy',
    'Record payment policy',
    'Which requests require payment. Match and amount are stored fields.',
    [f('match', 'Match', '/paid'), f('amount', 'Amount note', ''), f('currencyNote', 'Currency note', 'INR')],
    {
      policies: leaf('Policies', 'Match and amount stored on this policy.', 'Save policy', [
        f('match', 'Match', '/paid'),
        f('amount', 'Amount note', ''),
      ]),
      records: leaf('Policy records', 'Match and amount stored on this policy.', 'Save policy', [
        f('match', 'Match', '/paid'),
        f('amount', 'Amount note', ''),
      ]),
      events: leaf('Policy events', 'Desk writes for this policy.', 'Reload events', []),
      settings: leaf('Policy settings', SETTINGS_NOTE, 'Save settings', [f('currencyNote', 'Currency note', 'INR')]),
    }
  ),
  'monetization-settlements': product(
    'monetization-settlements',
    'settlement',
    'Record settlement',
    'Recorded settlement rows. Amounts stay as stored notes.',
    [f('amount', 'Amount note', ''), sel('settlementStatus', 'Status', ['recorded', 'pending', 'closed']), f('period', 'Period', '')],
    {
      settlements: leaf('Settlements', 'Amount and period stored on this row.', 'Save settlement', [
        f('amount', 'Amount note', ''),
        f('period', 'Period', ''),
      ]),
      records: leaf('Settlement records', 'Amount and period stored on this row.', 'Save settlement', [
        f('amount', 'Amount note', ''),
        f('period', 'Period', ''),
      ]),
      events: leaf('Settlement events', 'Desk writes for this settlement.', 'Reload events', []),
      settings: leaf('Settlement settings', SETTINGS_NOTE, 'Save settings', [
        sel('settlementStatus', 'Status', ['recorded', 'pending', 'closed']),
      ]),
    }
  ),
  'monetization-access': product(
    'monetization-access',
    'access attempt',
    'Record paid access',
    'Access attempts against paid resources. Result and time stay as stored notes.',
    [f('resource', 'Resource', ''), sel('result', 'Result', ['recorded', 'allowed', 'denied']), f('whenNote', 'When', '')],
    {
      attempts: leaf('Attempts', 'Resource and result stored on this row.', 'Save attempt', [
        f('resource', 'Resource', ''),
        sel('result', 'Result', ['recorded', 'allowed', 'denied']),
      ]),
      records: leaf('Access records', 'Resource and result stored on this row.', 'Save access', [
        f('resource', 'Resource', ''),
        sel('result', 'Result', ['recorded', 'allowed', 'denied']),
      ]),
      events: leaf('Access events', 'Desk writes for this row.', 'Reload events', []),
      settings: leaf('Access settings', SETTINGS_NOTE, 'Save settings', [f('whenNote', 'When', '')]),
    }
  ),
  'threat-events': product(
    'threat-events',
    'threat event',
    'Record threat event',
    'Recorded threat events for this account. Empty stays empty.',
    [sel('severity', 'Severity', ['low', 'medium', 'high']), f('indicator', 'Indicator', ''), f('whenNote', 'When', '')],
    {
      records: leaf('Records', 'Severity and indicator stored on this event.', 'Save event', [
        sel('severity', 'Severity', ['low', 'medium', 'high']),
        f('indicator', 'Indicator', ''),
      ]),
      rules: leaf('Event fields', 'Severity and indicator stored on this event.', 'Save event', [
        sel('severity', 'Severity', ['low', 'medium', 'high']),
        f('indicator', 'Indicator', ''),
      ]),
      events: leaf('Threat events', 'Desk writes for this record.', 'Reload events', []),
      settings: leaf('Event settings', SETTINGS_NOTE, 'Save settings', [f('whenNote', 'When', '')]),
    }
  ),
  'threat-indicators': product(
    'threat-indicators',
    'indicator',
    'Record indicator',
    'IP, domain, and hash indicators stored for this account.',
    [sel('indicatorType', 'Type', ['ip', 'domain', 'hash']), f('value', 'Value', ''), f('source', 'Source', '')],
    {
      indicators: leaf('Indicators', 'Type and value stored on this indicator.', 'Save indicator', [
        sel('indicatorType', 'Type', ['ip', 'domain', 'hash']),
        f('value', 'Value', ''),
      ]),
      rules: leaf('Indicator fields', 'Type and value stored on this indicator.', 'Save indicator', [
        sel('indicatorType', 'Type', ['ip', 'domain', 'hash']),
        f('value', 'Value', ''),
      ]),
      events: leaf('Indicator events', 'Desk writes for this indicator.', 'Reload events', []),
      settings: leaf('Indicator settings', SETTINGS_NOTE, 'Save settings', [f('source', 'Source', '')]),
    }
  ),
  'threat-reports': product(
    'threat-reports',
    'threat report',
    'Record threat report',
    'Analyst report records. Published time stays as a stored note.',
    [f('published', 'Published note', ''), area('summary', 'Summary', ''), sel('reportStatus', 'Status', ['draft', 'recorded', 'closed'])],
    {
      reports: leaf('Reports', 'Summary stored on this report.', 'Save report', [area('summary', 'Summary', '')]),
      rules: leaf('Report fields', 'Summary stored on this report.', 'Save report', [area('summary', 'Summary', '')]),
      events: leaf('Report events', 'Desk writes for this report.', 'Reload events', []),
      settings: leaf('Report settings', SETTINGS_NOTE, 'Save settings', [sel('reportStatus', 'Status', ['draft', 'recorded', 'closed'])]),
    }
  ),
  'threat-requirements': product(
    'threat-requirements',
    'requirement',
    'Record intelligence requirement',
    'Priority intelligence topics for this account.',
    [f('topic', 'Topic', ''), sel('priority', 'Priority', ['low', 'medium', 'high']), sel('requirementStatus', 'Status', ['open', 'recorded', 'closed'])],
    {
      requirements: leaf('Requirements', 'Topic and priority stored on this requirement.', 'Save requirement', [
        f('topic', 'Topic', ''),
        sel('priority', 'Priority', ['low', 'medium', 'high']),
      ]),
      rules: leaf('Requirement fields', 'Topic and priority stored on this requirement.', 'Save requirement', [
        f('topic', 'Topic', ''),
        sel('priority', 'Priority', ['low', 'medium', 'high']),
      ]),
      events: leaf('Requirement events', 'Desk writes for this requirement.', 'Reload events', []),
      settings: leaf('Requirement settings', SETTINGS_NOTE, 'Save settings', [
        sel('requirementStatus', 'Status', ['open', 'recorded', 'closed']),
      ]),
    }
  ),
  speed: product(
    'speed',
    'speed setting',
    'Record speed setting',
    'Minify and gzip flags apply to matching /c/ and /p/ responses on this deployment.',
    [f('hostname', 'Hostname', 'app.example.com', { type: 'hostname' }), sel('minify', 'Minify', ['off', 'on']), sel('compression', 'Compression', ['off', 'on'])],
    {
      minify: leaf('Minify', 'Minify HTML, CSS, and JavaScript on matching /c/ and /p/ responses on this deployment.', 'Save minify', [
        sel('minify', 'Minify', ['off', 'on']),
      ]),
      compression: leaf('Compression', 'Gzip matching /c/ and /p/ responses on this deployment.', 'Save compression', [
        sel('compression', 'Compression', ['off', 'on']),
      ]),
      probe: leaf('Probe', 'Request a /c/ or /p/ path and read minify and gzip response headers.', 'Probe headers', []),
      rules: leaf('Speed rules', 'Minify HTML, CSS, and JavaScript and gzip matching /c/ and /p/ responses on this deployment.', 'Save rule', [
        sel('minify', 'Minify', ['off', 'on']),
        sel('compression', 'Compression', ['off', 'on']),
      ]),
      purge: leaf('Purge', 'Optimization runs on each request. Origin cache purge stays on the Cache desk.', 'Review purge', []),
      settings: leaf('Speed settings', 'Hostname match for this setting. Blank hostname applies to every host on this deployment.', 'Save settings', [f('hostname', 'Hostname', '', { type: 'hostname' })]),
    }
  ),
  'cache-rules': product(
    'cache-rules',
    'cache rule',
    'Record cache rule',
    'Per-path cache rules apply TTL or bypass on /c/ on this deployment. Hit rates stay unpublished. Empty stays empty.',
    [
      f('hostname', 'Hostname', 'app.example.com', { type: 'hostname' }),
      f('match', 'Match', '/assets'),
      f('ttl', 'TTL', '3600'),
      sel('skip', 'Bypass cache', ['off', 'on']),
      f('priority', 'Priority', '100', { type: 'number' }),
    ],
    {
      rules: leaf('Cache rules', 'Match, TTL, bypass, and priority apply to /c/ on this deployment.', 'Save rule', [
        f('match', 'Match', '/assets'),
        f('ttl', 'TTL', '3600'),
        sel('skip', 'Bypass cache', ['off', 'on']),
        f('priority', 'Priority', '100', { type: 'number' }),
      ]),
      match: leaf('Match', 'Path match stored on this rule. Matching requests use the stored TTL or bypass on /c/.', 'Save match', [
        f('match', 'Match', '/assets'),
        f('hostname', 'Hostname', '', { type: 'hostname' }),
      ]),
      purge: leaf('Purge', 'Purge drops the in-process origin cache for cache policies on this account.', 'Purge cache', [
        f('purgeNote', 'Purge note', 'manual'),
      ]),
      settings: leaf('Rule settings', 'Hostname scope and rule defaults for /c/ on this deployment.', 'Save settings', [
        f('hostname', 'Hostname', '', { type: 'hostname' }),
        sel('skip', 'Bypass cache', ['off', 'on']),
      ]),
    }
  ),
  'waiting-room': product(
    'waiting-room',
    'waiting room',
    'Record waiting room',
    'Waiting room records. Capacity is a stored field on this account.',
    [f('hostname', 'Hostname', 'app.example.com', { type: 'hostname' }), f('capacity', 'Capacity', '100', { type: 'number' }), sel('roomStatus', 'Status', ['recorded', 'disabled'])],
    {
      rooms: leaf('Rooms', 'Hostname and capacity stored on this room.', 'Save room', [
        f('hostname', 'Hostname', '', { type: 'hostname' }),
        f('capacity', 'Capacity', '100', { type: 'number' }),
      ]),
      queue: leaf('Queue', 'Visitor queue counts stay unpublished. Admit and drain controls are not attached.', 'Reload queue', []),
      rules: leaf('Room rules', 'Capacity stored on this room.', 'Save rule', [f('capacity', 'Capacity', '100', { type: 'number' })]),
      purge: leaf('Reset', 'Records a reset timestamp on this room.', 'Record reset', [f('purgeNote', 'Reset note', 'manual')]),
      settings: leaf('Room settings', SETTINGS_NOTE, 'Save settings', [sel('roomStatus', 'Status', ['recorded', 'disabled'])]),
    }
  ),
  argo: product(
    'argo',
    'routing preference',
    'Record routing preference',
    'Routing preference records stored on this account.',
    [f('hostname', 'Hostname', 'app.example.com', { type: 'hostname' }), sel('mode', 'Mode', ['recorded', 'prefer-origin']), f('statusNote', 'Status', 'recorded')],
    {
      routing: leaf('Routing', 'Mode stored on this preference.', 'Save routing', [sel('mode', 'Mode', ['recorded', 'prefer-origin'])]),
      analytics: leaf('Analytics', 'Path latency and live route maps stay unpublished. Preference notes remain on this account.', 'Reload analytics', []),
      rules: leaf('Routing rules', 'Mode stored on this preference.', 'Save rule', [sel('mode', 'Mode', ['recorded', 'prefer-origin'])]),
      purge: leaf('Reset', 'Records a reset timestamp on this preference.', 'Record reset', [f('purgeNote', 'Reset note', 'manual')]),
      settings: leaf('Routing settings', SETTINGS_NOTE, 'Save settings', [f('hostname', 'Hostname', '', { type: 'hostname' })]),
    }
  ),
  snippets: product(
    'snippets',
    'snippet',
    'Save snippet',
    'Reusable request snippets stored on this account.',
    [sel('language', 'Language', ['js', 'json', 'text']), area('body', 'Body', ''), f('updatedNote', 'Updated note', '')],
    {
      records: leaf('Snippet body', 'Language and body stored on this snippet.', 'Save snippet', [
        sel('language', 'Language', ['js', 'json', 'text']),
        area('body', 'Body', ''),
      ]),
      snippets: leaf('Snippets', 'Language and body stored on this snippet.', 'Save snippet', [
        sel('language', 'Language', ['js', 'json', 'text']),
        area('body', 'Body', ''),
      ]),
      body: leaf('Snippet body', 'Language and body stored on this snippet.', 'Save snippet', [
        sel('language', 'Language', ['js', 'json', 'text']),
        area('body', 'Body', ''),
      ]),
      events: leaf('Snippet events', 'Desk writes for this snippet.', 'Reload events', []),
      settings: leaf('Snippet settings', SETTINGS_NOTE, 'Save settings', [sel('language', 'Language', ['js', 'json', 'text'])]),
    }
  ),
  lists: product(
    'lists',
    'list',
    'Record list',
    'Reusable hostname, IP, or ASN lists stored on this account.',
    [sel('kind', 'Kind', ['hostname', 'ip', 'asn']), area('items', 'Items', 'one per line'), f('itemCount', 'Items note', '')],
    {
      records: leaf('List items', 'Items stored on this list.', 'Save items', [area('items', 'Items', '')]),
      lists: leaf('Lists', 'Kind and items stored on this list.', 'Save list', [sel('kind', 'Kind', ['hostname', 'ip', 'asn'])]),
      items: leaf('List items', 'Items stored on this list.', 'Save items', [area('items', 'Items', '')]),
      events: leaf('List events', 'Desk writes for this list.', 'Reload events', []),
      settings: leaf('List settings', SETTINGS_NOTE, 'Save settings', [sel('kind', 'Kind', ['hostname', 'ip', 'asn'])]),
    }
  ),
  'ip-lists': product(
    'ip-lists',
    'IP list',
    'Record IP list',
    'Reusable IP allow and block lists stored on this account.',
    [sel('listMode', 'Mode', ['allow', 'block']), area('entries', 'Entries', 'one IP per line'), f('updatedNote', 'Updated note', '')],
    {
      records: leaf('IP entries', 'Entries stored on this list.', 'Save entries', [area('entries', 'Entries', '')]),
      lists: leaf('IP lists', 'Mode and entries stored on this list.', 'Save list', [sel('listMode', 'Mode', ['allow', 'block'])]),
      entries: leaf('IP entries', 'Entries stored on this list.', 'Save entries', [area('entries', 'Entries', '')]),
      events: leaf('List events', 'Desk writes for this list.', 'Reload events', []),
      settings: leaf('List settings', SETTINGS_NOTE, 'Save settings', [sel('listMode', 'Mode', ['allow', 'block'])]),
    }
  ),
  'shared-rules': product(
    'shared-rules',
    'ruleset',
    'Record ruleset',
    'Rulesets reused across desks. Attachment counts stay as stored notes.',
    [area('rules', 'Rules', ''), f('attached', 'Attached note', ''), f('updatedNote', 'Updated note', '')],
    {
      records: leaf('Ruleset body', 'Rules stored on this ruleset.', 'Save rules', [area('rules', 'Rules', '')]),
      rulesets: leaf('Rulesets', 'Rules stored on this ruleset.', 'Save ruleset', [area('rules', 'Rules', '')]),
      rules: leaf('Rules', 'Rules stored on this ruleset.', 'Save rules', [area('rules', 'Rules', '')]),
      events: leaf('Ruleset events', 'Desk writes for this ruleset.', 'Reload events', []),
      settings: leaf('Ruleset settings', SETTINGS_NOTE, 'Save settings', [f('attached', 'Attached note', '')]),
    }
  ),
  templates: product(
    'templates',
    'template',
    'Save template',
    'Desk templates for workers, pages, and policies. Stored on this account.',
    [sel('kind', 'Kind', ['worker', 'page', 'policy']), area('body', 'Body', ''), f('updatedNote', 'Updated note', '')],
    {
      records: leaf('Template body', 'Kind and body stored on this template.', 'Save template', [
        sel('kind', 'Kind', ['worker', 'page', 'policy']),
        area('body', 'Body', ''),
      ]),
      templates: leaf('Templates', 'Kind and body stored on this template.', 'Save template', [
        sel('kind', 'Kind', ['worker', 'page', 'policy']),
        area('body', 'Body', ''),
      ]),
      body: leaf('Template body', 'Kind and body stored on this template.', 'Save template', [
        sel('kind', 'Kind', ['worker', 'page', 'policy']),
        area('body', 'Body', ''),
      ]),
      events: leaf('Template events', 'Desk writes for this template.', 'Reload events', []),
      settings: leaf('Template settings', SETTINGS_NOTE, 'Save settings', [sel('kind', 'Kind', ['worker', 'page', 'policy'])]),
    }
  ),
  webhooks: product(
    'webhooks',
    'webhook',
    'Record webhook',
    'Outbound webhook endpoints. Last delivery stays empty until a test or writer records it.',
    [f('url', 'URL', 'https://example.com/hook', { type: 'url' }), f('events', 'Events', 'create,delete'), f('lastDelivery', 'Last delivery', '', { create: false, edit: false })],
    {
      records: leaf('Webhook target', 'URL and events stored on this endpoint.', 'Save webhook', [
        f('url', 'URL', 'https://example.com/hook', { type: 'url' }),
        f('events', 'Events', 'create,delete'),
      ]),
      endpoints: leaf('Endpoints', 'URL and events stored on this endpoint.', 'Save webhook', [
        f('url', 'URL', 'https://example.com/hook', { type: 'url' }),
        f('events', 'Events', 'create,delete'),
      ]),
      deliveries: leaf('Deliveries', 'Desk writes for this webhook. Use Test to POST a ping to the https URL.', 'Reload deliveries', [
        f('url', 'URL', 'https://example.com/hook', { type: 'url' }),
      ]),
      events: leaf('Delivery events', 'Desk writes for this webhook. Use Test to POST a ping to the https URL.', 'Reload events', [
        f('url', 'URL', 'https://example.com/hook', { type: 'url' }),
      ]),
      settings: leaf('Webhook settings', SETTINGS_NOTE, 'Save settings', [f('events', 'Events', 'create,delete')]),
    },
    { deleteLabel: 'Revoke' }
  ),
  'log-export': product(
    'log-export',
    'export destination',
    'Record log export',
    'Log export destinations. Status stays as a stored note until a writer records delivery.',
    [f('destination', 'Destination', 'https://example.com/logs', { type: 'url' }), f('dataset', 'Dataset', ''), sel('exportStatus', 'Status', ['recorded', 'paused'])],
    {
      records: leaf('Export target', 'Destination and dataset stored on this export.', 'Save export', [
        f('destination', 'Destination', '', { type: 'url' }),
        f('dataset', 'Dataset', ''),
      ]),
      destinations: leaf('Destinations', 'Destination and dataset stored on this export.', 'Save export', [
        f('destination', 'Destination', '', { type: 'url' }),
        f('dataset', 'Dataset', ''),
      ]),
      jobs: leaf('Jobs', 'Desk writes for this export. Empty stays empty until a writer records a job.', 'Reload jobs', []),
      events: leaf('Export events', 'Desk writes for this export.', 'Reload events', []),
      settings: leaf('Export settings', SETTINGS_NOTE, 'Save settings', [sel('exportStatus', 'Status', ['recorded', 'paused'])]),
    }
  ),
  'audit-log': product(
    'audit-log',
    'audit row',
    'Record audit note',
    'Account mutation history stored on this desk. Empty stays empty until a write is recorded.',
    [f('actor', 'Actor', ''), f('actionNote', 'Action', ''), f('whenNote', 'When', '')],
    {
      records: leaf('Audit rows', 'Actor and action stored on this row.', 'Save row', [
        f('actor', 'Actor', ''),
        f('actionNote', 'Action', ''),
      ]),
      events: leaf('Audit events', 'Desk writes for this audit desk.', 'Reload events', []),
      settings: leaf('Audit settings', SETTINGS_NOTE, 'Save settings', [f('whenNote', 'When', '')]),
    }
  ),
  preferences: product(
    'preferences',
    'preference set',
    'Save preferences',
    'Portal display and notification preferences stored on this account.',
    [sel('theme', 'Theme', ['system', 'light', 'dark']), f('locale', 'Locale', 'en-IN'), f('timezone', 'Timezone', 'Asia/Kolkata')],
    {
      records: leaf('Preference values', 'Theme and locale stored on this set.', 'Save preferences', [
        sel('theme', 'Theme', ['system', 'light', 'dark']),
        f('locale', 'Locale', 'en-IN'),
      ]),
      display: leaf('Display', 'Theme and locale stored on this set.', 'Save preferences', [
        sel('theme', 'Theme', ['system', 'light', 'dark']),
        f('locale', 'Locale', 'en-IN'),
      ]),
      events: leaf('Preference events', 'Desk writes for this preference set.', 'Reload events', []),
      settings: leaf('Preference settings', SETTINGS_NOTE, 'Save settings', [f('timezone', 'Timezone', 'Asia/Kolkata')]),
    }
  ),
};

export const CATALOG_PRODUCT_IDS = Object.keys(CATALOG_PRODUCTS);

export function catalogProductById(id: string): CatalogProduct | null {
  return CATALOG_PRODUCTS[id] || null;
}

export function catalogProductIdsMatchInventory(): boolean {
  const kinds = inventoryKinds().slice().sort();
  const products = CATALOG_PRODUCT_IDS.slice().sort();
  return kinds.length === products.length && kinds.every((kind, index) => kind === products[index]);
}

function fallbackLeafFields(productDef: CatalogProduct): CatalogProductField[] {
  return productDef.fields.filter((field) => field.edit !== false && !field.secret);
}

export function leafEditorFor(deskId: string, leafId: string): CatalogLeafEditor | null {
  const productDef = catalogProductById(deskId);
  const service = catalogServiceById(deskId);
  if (!productDef || !service) return null;
  const leaves = leavesForService(service);
  const leafDef = leaves.find((item) => item.id === leafId);
  if (!leafDef) return null;
  const copy = productDef.leafCopy[leafId];
  const showEvents = ['logs', 'events', 'metrics', 'analytics', 'query'].includes(leafId);
  return {
    leaf: leafId,
    title: copy?.title || leafDef.label,
    hint: copy?.hint || productDef.honesty,
    action: leafDef.action,
    stateKey: leafId,
    submitLabel: copy?.submitLabel || `Save ${leafDef.label}`,
    fields: copy?.fields?.length ? copy.fields : leafId === 'overview' ? [] : fallbackLeafFields(productDef),
    showEvents,
  };
}

export function metaText(metadata: Record<string, unknown>, key: string): string {
  const value = metadata[key];
  if (value == null || value === '') return '';
  return String(value);
}

export function createMetadataFromFields(
  fields: CatalogProductField[],
  values: Record<string, string>
): Record<string, string> {
  const metadata: Record<string, string> = {};
  for (const field of fields) {
    if (field.create === false) continue;
    const value = (values[field.key] || '').trim();
    if (!value) continue;
    metadata[field.key] = value;
  }
  return metadata;
}
