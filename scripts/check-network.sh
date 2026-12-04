#!/usr/bin/env bash
set -euo pipefail

WEB_URL="${WEB_URL:-http://127.0.0.1:8080}"
API_URL="${API_URL:-http://127.0.0.1:8000}"

for command in hostname ip ss curl; do
  command -v "${command}" >/dev/null || { echo "Missing required command: ${command}" >&2; exit 1; }
done

printf '\n== Identity ==\n'
printf 'user: '; id -un
printf 'host: '; hostname -f 2>/dev/null || hostname
printf '\n== Addressing and routes ==\n'
ip -brief address
ip route
printf '\n== Listening TCP ports ==\n'
ss -lnt
printf '\n== Application connectivity ==\n'
curl --fail --silent --show-error --include "${WEB_URL}/health"
printf '\n'
curl --fail --silent --show-error "${API_URL}/health"
printf '\n'
curl --fail --silent --show-error "${WEB_URL}/api/vehicles" | head -c 500
printf '\nNetwork checks passed.\n'