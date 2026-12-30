/**
 * Connector inventory is check-in state, not every named tunnel row.
 * VaultHost connectors report platform/hostname on the FRP relay.
 */

export type ConnectorReplica = {
  hostname?: string;
  version?: string;
  platform?: string;
  connectedAt?: string;
};

export type ConnectorDeskRow = {
  id: string;
  name?: string;
  lastSeenAt?: string | null;
  health?: string;
  connector?: Record<string, unknown> | null;
  live?: { online?: boolean; replicas?: number } | null;
  replicas?: ConnectorReplica[] | null;
};

function textField(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function connectorOs(row: ConnectorDeskRow): string {
  const info = row.connector || {};
  const fromInfo = textField(info.platform) || textField(info.os) || textField(info.hostname);
  if (fromInfo) return fromInfo;
  const replica = (row.replicas || []).find((item) => textField(item.platform) || textField(item.hostname));
  return replica ? textField(replica.platform) || textField(replica.hostname) : '';
}

export function connectorHasCheckedIn(row: ConnectorDeskRow): boolean {
  if (row.lastSeenAt) return true;
  if (row.live?.online) return true;
  if ((row.replicas || []).length > 0) return true;
  const info = row.connector || {};
  return Boolean(
    textField(info.platform) ||
      textField(info.os) ||
      textField(info.hostname) ||
      textField(info.version),
  );
}
