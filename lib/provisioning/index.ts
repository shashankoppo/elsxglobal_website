/**
 * VaultHost Provisioning adapters — re-exports.
 * Runtime provisioning goes through ProvisioningEngine only (API-first).
 */

export interface ProvisioningAdapter {
  id: string;
  name: string;
  createService(serviceId: string, params: Record<string, any>): Promise<{ success: boolean; data?: any; error?: string }>;
  suspendService(serviceId: string): Promise<{ success: boolean; error?: string }>;
  terminateService(serviceId: string): Promise<{ success: boolean; error?: string }>;
  startService?(serviceId: string): Promise<{ success: boolean; error?: string }>;
  restartService?(serviceId: string): Promise<{ success: boolean; error?: string }>;
  snapshotService?(serviceId: string, snapshotName: string): Promise<{ success: boolean; data?: any; error?: string }>;
  listSnapshots?(serviceId: string): Promise<{ success: boolean; data?: any; error?: string }>;
  getMetrics?(serviceId: string): Promise<{ success: boolean; data?: any; error?: string }>;
}

export { PterodactylAdapter } from './pterodactyl';
export { ProxmoxAdapter } from './proxmox';
export { HestiaCPAdapter } from './hestiacp';
export { CyberPanelAdapter } from './cyberpanel';
export { LocalComputeAdapter } from './localCompute';
export { ProvisioningEngine, type ServiceMetrics } from './ProvisioningEngine';
import { ProvisioningEngine } from './ProvisioningEngine';

/** @deprecated Use ProvisioningEngine.provisionService — kept for import compatibility */
export async function provisionService(serviceId: string) {
  return ProvisioningEngine.provisionService(serviceId);
}
