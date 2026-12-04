#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/fleettrack}"
SERVICE_USER="fleettrack"
SERVICE_GROUP="fleetops"

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run as root: sudo APP_DIR=/opt/fleettrack $0" >&2
  exit 1
fi
if [[ ! -f "${APP_DIR}/compose.yaml" ]]; then
  echo "compose.yaml not found in ${APP_DIR}; deploy the repository there first." >&2
  exit 1
fi
for command in docker systemctl; do
  command -v "${command}" >/dev/null || { echo "Missing required command: ${command}" >&2; exit 1; }
done

getent group "${SERVICE_GROUP}" >/dev/null || groupadd --system "${SERVICE_GROUP}"
id "${SERVICE_USER}" >/dev/null 2>&1 || useradd --system --gid "${SERVICE_GROUP}" --home-dir "${APP_DIR}" --no-create-home --shell /usr/sbin/nologin "${SERVICE_USER}"
if getent group docker >/dev/null; then
  usermod -aG docker "${SERVICE_USER}"
else
  echo "Docker group is missing; install Docker Engine before enabling the service." >&2
  exit 1
fi

chown -R "${SERVICE_USER}:${SERVICE_GROUP}" "${APP_DIR}"
chmod 0750 "${APP_DIR}"
install -m 0644 "${APP_DIR}/systemd/fleettrack.service" /etc/systemd/system/fleettrack.service
systemctl daemon-reload
systemctl enable --now fleettrack.service
systemctl --no-pager --full status fleettrack.service