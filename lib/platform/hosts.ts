/**
 * Public hostnames. Product DNS is elsxglobal.com (paths or subdomains).
 * Product surfaces use elsxglobal.com paths or subdomains.
 */
export const PLATFORM_APEX = 'elsxglobal.com';

export function platformHost(label: string): string {
  const name = label.replace(/^\.+|\.+$/g, '');
  return name ? `${name}.${PLATFORM_APEX}` : PLATFORM_APEX;
}
