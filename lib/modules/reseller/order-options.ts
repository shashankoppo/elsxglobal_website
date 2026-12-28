/**
 * Reseller order deploy options match VaultHost checkout self-serve.
 * International regions stay on the contact quote path.
 */

export const RESELLER_ORDER_OS = [
  { id: 'ubuntu-22.04', label: 'Ubuntu 22.04 LTS' },
  { id: 'ubuntu-24.04', label: 'Ubuntu 24.04 LTS' },
  { id: 'debian-12', label: 'Debian 12 (Bookworm)' },
  { id: 'almalinux-9', label: 'AlmaLinux 9' },
  { id: 'windows-2022', label: 'Windows Server 2022' },
] as const;

export const RESELLER_ORDER_LOCATIONS = [
  { id: 'pune', label: 'Pune, India' },
  { id: 'delhi', label: 'Delhi NCR, India' },
  { id: 'mumbai', label: 'Mumbai, India' },
] as const;

export function isResellerOrderOs(value: string): boolean {
  return RESELLER_ORDER_OS.some((item) => item.id === value);
}

export function isResellerOrderLocation(value: string): boolean {
  return RESELLER_ORDER_LOCATIONS.some((item) => item.id === value);
}
