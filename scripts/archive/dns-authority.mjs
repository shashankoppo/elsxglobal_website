#!/usr/bin/env node
/**
 * Archived 2027-01-02. This UDP-only responder is not part of the VaultDNS
 * control plane. Authoritative answers come from PowerDNS after nameserver
 * delegation. Do not run this script in production.
 */
console.error('dns-authority is archived. Use PowerDNS via deploy/docker-compose.dns.yml.');
process.exit(1);
