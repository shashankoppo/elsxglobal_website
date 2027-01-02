#!/usr/bin/env bash
# Local verification helpers for VaultDNS. Requires a session cookie or API key.
# Does not write production data unless you point BASE at production yourself.
set -euo pipefail
BASE="${1:-http://127.0.0.1:3000}"
KEY="${VH_API_KEY:-}"

echo "GET cookie desk"
curl -sS -o /tmp/dns-get.json -w "%{http_code}\n" "$BASE/api/cloud/dns" || true

if [ -n "$KEY" ]; then
  echo "GET /api/v1/dns with API key and no cookies"
  curl -sS -o /tmp/dns-v1.json -w "%{http_code}\n" -H "Authorization: Bearer $KEY" "$BASE/api/v1/dns"
  echo "Negative: foreign zone id"
  curl -sS -o /tmp/dns-idor.json -w "%{http_code}\n" -H "Authorization: Bearer $KEY" "$BASE/api/v1/dns?zone=00000000-0000-4000-8000-000000000099"
fi

echo "Registrar DNS path remains /api/portal/domains"
curl -sS -o /dev/null -w "%{http_code}\n" "$BASE/api/portal/domains" || true
