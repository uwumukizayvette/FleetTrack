# FleetTrack Operations

FleetTrack is a demonstration fleet operations dashboard for a regional delivery cooperative. It brings vehicle availability, maintenance state, and dispatch assignment into one small, deployable service.

## Run locally

Requirements: Docker Desktop with Docker Compose.

```powershell
docker compose up --build
```

Open http://localhost:8080. The API health check is at http://localhost:8000/health. The database is seeded with synthetic sample vehicles on first start. The PostgreSQL volume persists across restarts.

Create an account from the sign-in screen on first use. Account passwords are stored as bcrypt hashes and login sessions are stored in PostgreSQL. Compose uses a local-only session secret; replace it before sharing or deploying the stack.

Stop with `docker compose down`; add `-v` only when you intentionally want to delete the local database volume.

## Services

- `web`: React + TypeScript + Vite, served by an unprivileged Nginx container.
- `api`: Node.js + Express + `pg`, with health and vehicle endpoints.
- `db`: PostgreSQL 16 with a persistent named volume and a container health check.

The browser talks to `/api`; Nginx proxies that path to the API over the Compose network. The database is not published to the host. Compose credentials are for local demonstration only and must be replaced with managed secrets before any shared deployment.

## API

- `GET /health`
- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`
- `GET /api/vehicles`
- `GET /api/vehicles/export` as a CSV attachment, with optional `status` and `search` filters
- `GET /api/vehicles/{id}`
- `POST /api/vehicles` with `unit_number`, `vehicle_type`, `location`, `status`, and `driver`
- `PUT /api/vehicles/{id}` to update those vehicle fields
- `DELETE /api/vehicles/{id}` to remove a vehicle
- `PATCH /api/vehicles/{id}/status` with a `status` value

Vehicle API routes require a signed-in session. Authentication uses an HTTP-only, same-site cookie; set `SESSION_COOKIE_SECURE=true` when serving the application over HTTPS.

This is a teaching/demo application, not a production fleet or safety management system. Records are synthetic and authentication is intentionally out of scope.
## Version Control Workflow

FleetTrack uses Git feature branches to manage development changes separately from the stable main branch. Changes are committed before being merged into main.
