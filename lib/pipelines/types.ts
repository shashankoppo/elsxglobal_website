export type PipelineStoreKind = 'kv' | 'storage';

export type PipelineStore = {
  id: string;
  name: string;
  kind: PipelineStoreKind;
  ownerId: string;
  itemCount: number | null;
};

export type PipelineRecord = {
  id: string;
  name: string;
  status: string;
  sourceType: PipelineStoreKind;
  source: string;
  sinkType: PipelineStoreKind;
  sink: string;
  lastRunAt: string | null;
  lastCopied: number | null;
  lastBytes: number | null;
  lastError: string | null;
  created_at?: string;
  updated_at?: string;
};

export type PipelineEvent = {
  id?: string;
  action?: string;
  outcome?: string;
  detail?: string;
  created_at?: string;
};

export type PipelineMeters = {
  pipelines: number | null;
  kvNamespaces: number | null;
  buckets: number | null;
  lastCopied: number | null;
};

export type PipelineProvider = {
  connected: boolean;
  name: string;
  detail: string;
};

export type PipelineDeskPayload = {
  pipelines: PipelineRecord[];
  stores: {
    kv: PipelineStore[];
    buckets: PipelineStore[];
  };
  meters: PipelineMeters;
  provider: PipelineProvider;
  events?: PipelineEvent[];
};

export const PIPELINE_KIND = 'pipelines';

export const PIPELINE_HONESTY =
  'A run copies keys or objects between two stores that already exist on this account. Streaming ingest and throughput charts stay unavailable.';
