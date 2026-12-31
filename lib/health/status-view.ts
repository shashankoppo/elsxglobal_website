export type ProbeStatus = 'operational' | 'degraded' | 'outage' | 'unknown';

export type StatusComponent = {
  id: string;
  name: string;
  status: ProbeStatus;
  latencyMs: number | null;
  detail: string;
  live: boolean;
  group?: string;
};

export type StatusSummary = {
  total: number;
  operational: number;
  degraded: number;
  outage: number;
  unknown: number;
};

export type StatusPayload = {
  overall: ProbeStatus;
  checkedAt: string;
  provenance: string;
  slaTarget: string;
  components: StatusComponent[];
  notes: string[];
  summary?: StatusSummary;
};

export const STATUS_GROUP_LABELS: Record<string, string> = {
  'control-plane': 'Control plane',
  commerce: 'Commerce',
  optional: 'Optional adapters',
  basics: 'Public routes',
  desks: 'Desk APIs',
  data: 'Data tables',
  routes: 'Other probes',
};

export function statusLabel(status: ProbeStatus): string {
  if (status === 'operational') return 'All Systems Operational';
  if (status === 'degraded') return 'Degraded Performance';
  if (status === 'outage') return 'Service Disruption';
  return 'Status Unknown';
}

export function summarizeStatus(components: StatusComponent[]): StatusSummary {
  return {
    total: components.length,
    operational: components.filter((row) => row.status === 'operational').length,
    degraded: components.filter((row) => row.status === 'degraded').length,
    outage: components.filter((row) => row.status === 'outage').length,
    unknown: components.filter((row) => row.status === 'unknown').length,
  };
}

export function groupStatusComponents(components: StatusComponent[]): Array<{ id: string; label: string; rows: StatusComponent[] }> {
  const buckets = new Map<string, StatusComponent[]>();
  for (const row of components) {
    const group = row.group || 'routes';
    const list = buckets.get(group) || [];
    list.push(row);
    buckets.set(group, list);
  }
  const order = ['control-plane', 'commerce', 'optional', 'basics', 'desks', 'data', 'routes'];
  const ids = [...order.filter((id) => buckets.has(id)), ...[...buckets.keys()].filter((id) => !order.includes(id))];
  return ids.map((id) => ({
    id,
    label: STATUS_GROUP_LABELS[id] || id,
    rows: buckets.get(id) || [],
  }));
}

export function filterStatusComponents(
  components: StatusComponent[],
  query: string,
  issuesOnly: boolean,
): StatusComponent[] {
  const needle = query.trim().toLowerCase();
  return components.filter((row) => {
    if (issuesOnly && row.status === 'operational') return false;
    if (!needle) return true;
    return [row.name, row.id, row.detail, row.status, row.group].some((value) =>
      String(value || '').toLowerCase().includes(needle),
    );
  });
}
