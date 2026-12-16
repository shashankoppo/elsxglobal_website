/** Universal Connector Registry — capability-declared backends (ADR-010). */

export type ConnectorFamily =
  | 'hypervisor'
  | 'panel'
  | 'os_fleet'
  | 'analytics'
  | 'isp'
  | 'observability'
  | 'payment'
  | 'dns'
  | 'storage'
  | 'edge'
  | 'marketplace'
  | 'vdr'
  | 'collaboration'

export type ConnectorStatus = 'real' | 'partial' | 'later' | 'partner' | 'human';

export interface DriverCapabilities {
  supportsCreate: boolean;
  supportsResize: boolean;
  supportsSnapshots: boolean;
  supportsMigrate: boolean;
  supportsConsole: boolean;
  supportsCloudInit: boolean;
  supportsSuspend: boolean;
  supportsMetrics: boolean;
  supportsEventsIngest: boolean;
  supportsHealthcheck: boolean;
}

export const EMPTY_CAPABILITIES: DriverCapabilities = {
  supportsCreate: false,
  supportsResize: false,
  supportsSnapshots: false,
  supportsMigrate: false,
  supportsConsole: false,
  supportsCloudInit: false,
  supportsSuspend: false,
  supportsMetrics: false,
  supportsEventsIngest: false,
  supportsHealthcheck: false,
};

export type ConnectorAuth = 'mtls' | 'api_key' | 'oauth' | 'basic' | 'none';

export interface ConnectorHealth {
  ok: boolean;
  detail: string;
  checkedAt: string;
}

export interface ConnectorManifest {
  id: string;
  name: string;
  family: ConnectorFamily;
  status: ConnectorStatus;
  licenseAdr?: string;
  capabilities: DriverCapabilities;
  auth: ConnectorAuth;
  summary: string;
  healthcheck: () => Promise<ConnectorHealth>;
}
