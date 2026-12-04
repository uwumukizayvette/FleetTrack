# FleetTrack DevOps Runbook

## Local stack and checks

Run from the repository root in PowerShell:

```powershell
docker compose config --quiet
docker compose up --build -d
docker compose ps
Invoke-RestMethod http://localhost:8000/health
Invoke-RestMethod http://localhost:8000/api/vehicles
Invoke-WebRequest http://localhost:8080
```

Open http://localhost:8080, select **Create account**, and register with your own email and a password of at least eight characters. Registration signs you in automatically. Use the profile control at the bottom of the sidebar to sign out. The API health endpoint is http://localhost:8000/health. The API is bound to loopback only; PostgreSQL has no host port mapping. Run the Node.js test suite with:

```powershell
npm --prefix backend test
```

The named database volume stores fleet data, accounts, and sessions and survives restarts; only use `docker compose down -v` to intentionally erase it. Compose contains a local-only session secret. Replace it with a randomly generated value of at least 32 bytes before a shared deployment; set `SESSION_COOKIE_SECURE=true` when HTTPS is enabled. Never publish the local demo credentials or a production session secret.

## Linux administration and networking

Place the repository at `/opt/fleettrack` on a Linux host with Docker Engine and systemd, then run `sudo bash /opt/fleettrack/scripts/linux-admin-setup.sh`. The script creates the `fleettrack` system user and `fleetops` group, assigns directory ownership, and enables the systemd unit. Membership in the Docker group is effectively root-equivalent; use a rootless Docker deployment or a dedicated deployment mechanism for a hardened production host. Check the service with `systemctl status fleettrack` and `journalctl -u fleettrack`.

Run `bash scripts/check-network.sh` from the host after startup. It prints the actual account, hostname, interface addresses, routes, listening ports, and probes the frontend, API, and vehicle endpoint. Do not copy sample output into assessment evidence; capture your actual host values and results.

## Git workflow

Initialize and publish the repository under an account you control so the assessor can access it. Create meaningful commits as you work, then demonstrate an actual feature branch and merge rather than manufacturing history solely for a screenshot:

```sh
git init -b main
git add README.md compose.yaml backend frontend scripts systemd k8s docs
git commit -m "Build FleetTrack operations application"
git switch -c feature/<real-change>
# Make and test a small, genuine improvement on this branch.
git add <changed-files>
git commit -m "<describe the change>"
git switch main
git merge --no-ff feature/<real-change>
git log --oneline --graph --all
git status --short --branch
git remote add origin <your-repository-url>
git push -u origin main
```

Replace placeholders with your actual change and repository. Save the real history, merge result, clean/dirty status, and accessible URL for the report. Do not claim a merge or publish until you have completed it.

## Kubernetes

The manifest at `k8s/fleettrack.yaml` targets a cluster that can pull `postgres:16-alpine` and has a default StorageClass. Build and make both application images available to the selected cluster using that cluster's image-loading workflow. Replace the database placeholders and set `SESSION_SECRET` to a randomly generated value of at least 32 bytes before applying; do not commit real credentials. Set `SESSION_COOKIE_SECURE` to `true` when the service is exposed behind HTTPS. Then:

```sh
kubectl apply -f k8s/fleettrack.yaml
kubectl rollout status statefulset/db
kubectl rollout status deployment/fleettrack-api
kubectl rollout status deployment/fleettrack-web
kubectl get deployments,pods,services,pvc
kubectl scale deployment/fleettrack-api --replicas=3
kubectl rollout status deployment/fleettrack-api
kubectl port-forward service/web 8080:8080
```

Visit http://localhost:8080 while port-forwarding. Kubernetes Secrets are base64-encoded at rest by default, not encrypted by that encoding; configure cluster encryption/RBAC or an external secret manager for real deployments. The sample manifest is intended for a local teaching cluster, not a production security boundary.

## Evidence discipline

Use your own account and host in terminal captures. Number and caption screenshots, retain complete command outputs and timestamps, record observed failures before fixes and rerun checks after changes. Never put passwords, tokens, private keys, or live database URLs into screenshots, Git history, or the report. The Markdown outline in `docs/report-template.md` provides the requested report sections and five repeated implementation subheadings; export a completed, evidence-backed copy to PDF yourself.