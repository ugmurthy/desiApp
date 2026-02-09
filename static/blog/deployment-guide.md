---
title: "Deploying Bun/Fastify/SQLite Backends"
date: "2026-02-08"
author: "desiApp"
excerpt: "This guide provides step-by-step instructions to set up, Dockerize, and deploy a backend application built with Bun 1.3.5, Fastify, and SQLite3"
readTime: 6
---

# Bun/Fastify/SQLite Deployment Guide

This guide provides step-by-step instructions to set up, Dockerize, and deploy a backend application built with Bun 1.3.5, Fastify, and SQLite3. The app exposes two routes:

- `GET /health`: Returns the backend status.
- `GET /users`: Returns a list of dummy users from the SQLite database.

The database is initialized with a schema and sample data on startup. We'll cover local setup, Dockerization, and deployments to Fly.io (with volume persistence for SQLite) and Oracle Cloud Infrastructure (OCI) Container Instances (with optional block volume for persistence).

## Prerequisites

- **Bun 1.3.5**: Install from [bun.sh](https://bun.sh) (e.g., `curl -fsSL https://bun.sh/install | bash`).
- **Docker**: Installed and running (for building and testing images).
- **Fly.io**:
  - Account at [fly.io](https://fly.io).
  - `flyctl` CLI: `curl -L https://fly.io/install.sh | sh`.
- **Oracle Cloud Infrastructure (OCI)**:
  - Free tier account at [cloud.oracle.com](https://cloud.oracle.com).
  - OCI CLI: Install from [docs.oracle.com/en-us/iaas/Content/API/Concepts/cliconcepts.htm](https://docs.oracle.com/en-us/iaas/Content/API/Concepts/cliconcepts.htm) and configure with `oci setup config`.
  - Docker login access to OCI Container Registry (OCIR).
- Git (optional, for version control).
- Basic familiarity with terminals and Markdown.

## 1. Application Code Setup

Create a new directory for the project:

```bash
mkdir bun-fastify-sqlite-app
cd bun-fastify-sqlite-app
```

### package.json

Save this as `package.json`:

```json
{
  "name": "bun-fastify-sqlite-app",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "start": "bun index.ts",
    "dev": "bun --hot index.ts"
  },
  "dependencies": {
    "fastify": "^5.0.4",
    "sqlite3": "^5.1.7"
  }
}
```

### index.ts

Save this as `index.ts` (main server file; initializes DB and routes):

```typescript
import fastify from "fastify";
import { readFileSync } from "node:fs";

const server = fastify({ logger: true });
const port = 3000;
const dbPath = "app.db";

const sqlite3 = await import("sqlite3");
const db = new sqlite3.default.Database(dbPath);

const schemaSql = readFileSync("schema.sql", "utf8");
db.exec(schemaSql);

server.get("/health", async () => {
  return { status: "healthy" };
});

server.get("/users", async () => {
  return new Promise((resolve, reject) => {
    db.all("SELECT * FROM users", (err: Error | null, rows: unknown[]) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows);
      }
    });
  });
});

server.addHook("onClose", (fastify, done) => {
  db.close((err) => {
    if (err) {
      fastify.log.error(err);
    }
    done();
  });
});

const start = async () => {
  try {
    await server.listen({ port, host: "0.0.0.0" });
    console.log(`Server running on http://0.0.0.0:${port}`);
  } catch (err) {
    server.log.error(err);
    process.exit(1);
  }
};

process.on("SIGTERM", async () => {
  await server.close();
});

start();
```

### schema.sql

Save this as `schema.sql` (DB schema and sample data):

```sql
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE
);

INSERT OR IGNORE INTO users (name, email) VALUES
  ('John Doe', 'john@example.com'),
  ('Jane Smith', 'jane@example.com');
```

### Local Testing

1. Install dependencies: `bun install`.
2. Run in dev mode: `bun dev`.
3. Test routes:
   - `curl http://localhost:3000/health` → `{"status":"healthy"}`
   - `curl http://localhost:3000/users` → `[{"id":1,"name":"John Doe","email":"john@example.com"},...]`
4. Verify `app.db` is created.

Commit to Git if desired: `git init && git add . && git commit -m "Initial app"`.

## 2. Dockerization

### Dockerfile

Save this as `Dockerfile` (multi-stage build for slim production image):

```dockerfile
# syntax=docker/dockerfile:1

# Builder stage
FROM oven/bun:1.3.5 AS builder
WORKDIR /app

# Install dependencies
COPY package.json bun.lockb* ./
RUN bun install --frozen-lockfile

# Copy application files
COPY . .

# Production stage (slim image)
FROM oven/bun:1.3.5-slim
WORKDIR /app

# Copy production dependencies from builder
COPY --from=builder --chown=bun:bun /app/node_modules ./node_modules

# Copy application source code
COPY --from=builder --chown=bun:bun /app/index.ts .
COPY --from=builder --chown=bun:bun /app/schema.sql .

# Switch to non-root user
USER bun

# Expose port
EXPOSE 3000

# Healthcheck
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/health || exit 1

# Start the application
CMD ["bun", "index.ts"]
```

**Notes**:

- Uses official Bun Docker images.
- `HEALTHCHECK` fixed to use `wget` (available in slim image) for `/health`.
- DB file `app.db` writes to `/app/app.db`.

### Local Docker Testing

1. Build: `docker build -t bun-fastify-app .`
2. Run: `docker run -p 3000:3000 bun-fastify-app`
3. Test as above (DB initializes inside container).

## 3. Deployment to Fly.io

Fly.io requires a `fly.toml` config and a volume for SQLite persistence (`app.db`).

### Step 1: Prepare fly.toml

Generate or create `fly.toml`:

```toml
app = "bun-fastify-sqlite"  # Replace with your unique app name
primary_region = "iad"      # Choose closest region: fly regions list

[build]
  dockerfile = "Dockerfile"

[http_service]
  internal_port = 3000
  force_https = true
  auto_stop_machines = true
  auto_start_machines = true
  min_machines_running = 0

[mounts]
  source = "sqlite_data"
  destination = "/app"
```

**Key**: `[mounts]` persists `/app` (including `app.db`).

### Step 2: Deploy

1. Login: `flyctl auth login`.
2. Launch (generates `fly.toml`): `flyctl launch --no-deploy --name bun-fastify-sqlite`.
   - Edit `fly.toml` as above.
3. Create volume: `flyctl volumes create sqlite_data -s 1 -r iad` (1GB; adjust region/size).
4. Deploy: `flyctl deploy`.
5. Scale: `flyctl scale vm shared-cpu-1x --max-per-region 1`.
6. Get URL: `flyctl apps list` or `flyctl open`.

### Step 3: Verify

- App URL: `https://bun-fastify-sqlite.fly.dev/health`
- `/users` returns data (persists across restarts).
- Logs: `flyctl logs`.
- SSH for DB init if needed: `flyctl ssh console` then `bun index.ts` (rare, as schema runs on start).

**Persistence Note**: Volume ensures `app.db` survives deploys/restarts (see Fly.io docs/community for SQLite: https://community.fly.io/t/deploying-machines-with-sqlite-db-on-a-volume/12774).

## 4. Deployment to Oracle Cloud Infrastructure (OCI)

Uses OCI Container Registry (OCIR) for images and Container Instances for runtime (serverless). Optional block volume for persistence.

### Step 1: Setup OCIR

1. Login to OCI Console → Developer Services → Container Registry.
2. Create repo: e.g., `bun/fastify/sqlite` (in your compartment/region).
3. Note repo URL: `iad.ocir.io/<tenancy>/<username>/bun/fastify/sqlite` (replace placeholders).

### Step 2: Build and Push Image

1. Auth Docker: `docker login iad.ocir.io` (use OCI API key or `oci ce registry`).
   - Or: `podman login iad.ocir.io` if using Podman.
2. Tag: `docker tag bun-fastify-app iad.ocir.io/<tenancy>/<username>/bun/fastify/sqlite:latest`
3. Push: `docker push iad.ocir.io/<tenancy>/<username>/bun/fastify/sqlite:latest`

### Step 3: Deploy Container Instance

1. OCI Console → Developer Services → Container Instances → Create Container Instance.
   - **Image**: `iad.ocir.io/<tenancy>/<username>/bun/fastify/sqlite:latest`
   - **Container Name**: `bun-app`
   - **Port**: 3000 (TCP, public if needed).
   - **Resources**: 1 OCPU, 1GB RAM (free tier friendly).
   - **Persistence** (optional for SQLite):
     - Attach Block Volume (create 50GB boot/BV): Mount at `/app` (matches `dbPath`).
   - **Environment**: None needed.
   - **Restart Policy**: Always.
2. Create → Note public IP/DNS.

CLI Alternative:

```bash
oci ce container-instance create \
  --compartment-id <compartment-ocid> \
  --display-name "bun-app" \
  --image-pull-policy IF_NOT_PRESENT \
  --image "iad.ocir.io/<tenancy>/<username>/bun/fastify/sqlite:latest" \
  --shape CI.Standard.A1.Flex \
  --memory-limit-in-g-bytes 1 \
  --ocpu-limit 1 \
  --containers '[{"name": "app", "image": "iad.ocir.io/<tenancy>/<username>/bun/fastify/sqlite:latest", "ports": [{"internalPort": 3000, "protocol": "TCP"}]}]' \
  --availability-domain <your-ad>
```

### Step 4: Verify

- Get endpoint: OCI Console → Container Instance → Access (e.g., `http://<public-ip>:3000/health`).
- Test `/health` and `/users`.
- Logs: Console or `oci ce container-instance logs`.
- Scale/Delete via Console/CLI.

**Persistence Note**: Use Block Volume mounted at `/app` for `app.db`. Schema auto-inits. See OCI docs: https://docs.oracle.com/en-us/iaas/container-instances/home.htm.

## Troubleshooting

- **DB Empty**: Schema runs on first start; check logs/permissions.
- **Ports**: Ensure firewall/VCN allows 3000.
- **Costs**: Fly.io free tier; OCI always-free Container Instance (limits apply).
- **Updates**: Rebuild/push/deploy image.

This completes the deployment! App is live on both platforms.
