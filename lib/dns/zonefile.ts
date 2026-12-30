import { inventoryNameservers } from '@/lib/dns/records';

export type ZoneRecord = {
  type: string;
  name: string;
  content: string;
  ttl?: number | null;
  priority?: number | null;
};

export function zoneFileName(domain: string): string {
  return `db.${domain.replace(/\.$/, '').toLowerCase()}`;
}

export function renderZoneFile(domain: string, records: ZoneRecord[], serial = Math.floor(Date.now() / 1000)): string {
  const zone = domain.replace(/\.$/, '').toLowerCase();
  const nameservers = inventoryNameservers(null);
  const ns = nameservers.length > 0 ? nameservers : [`ns1.${zone}`, `ns2.${zone}`];
  const lines = [
    `$ORIGIN ${zone}.`,
    '$TTL 300',
    `@ IN SOA ${ns[0]}. hostmaster.${zone}. ${serial} 7200 3600 1209600 300`,
    ...ns.map((host) => `@ IN NS ${host}.`),
  ];
  for (const record of records) {
    const type = String(record.type || '').toUpperCase();
    const name = !record.name || record.name === '@' ? '@' : record.name;
    const ttl = Number(record.ttl) > 0 ? Number(record.ttl) : 300;
    if (type === 'MX') {
      lines.push(`${name} ${ttl} IN MX ${Number(record.priority) || 10} ${record.content.replace(/\.$/, '')}.`);
    } else if (type === 'CNAME' || type === 'NS' || type === 'PTR') {
      lines.push(`${name} ${ttl} IN ${type} ${record.content.replace(/\.$/, '')}.`);
    } else if (type === 'TXT') {
      lines.push(`${name} ${ttl} IN TXT "${record.content.replace(/"/g, '\\"')}"`);
    } else {
      lines.push(`${name} ${ttl} IN ${type} ${record.content}`);
    }
  }
  return `${lines.join('\n')}\n`;
}
