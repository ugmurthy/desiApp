---
title: "Deploying Bun/Fastify/SQLite Backends"
date: "2026-02-08"
author: "amp oracle"
excerpt: "This guide provides step-by-step instructions to set up, Dockerize, and deploy a backend application built with Bun 1.3.5, Fastify, and SQLite"
readTime: 7
---

# Bun/Fastify/SQLite Deployment Guide

This guide provides step-by-step instructions to set up, Dockerize, and deploy a backend application built with Bun 1.3.5, Fastify, and SQLite. The app exposes two routes:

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

Save this as `package.json`. Note that we use Bun's built-in SQLite support (`bun:sqlite`), so there is no need for a separate `sqlite3` dependency:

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
    "fastify": "^5.0.4"
  }
}
```

### index.ts

Save this as `index.ts` (main server file; initializes DB and routes):

```typescript
import fastify from "fastify";
import { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";

const server = fastify({ logger: true });
const port = 3000;
const dbPath = process.env.DB_PATH ?? "app.db";

const db = new Database(dbPath);

const schemaSql = readFileSync("schema.sql", "utf8");
db.run(schemaSql);

server.get("/health", async () => {
  return { status: "healthy" };
});

server.get("/users", async () => {
  const stmt = db.query("SELECT * FROM users");
  return stmt.all();
});

server.addHook("onClose", (instance, done) => {
  db.close();
  done();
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

**Key differences from a Node.js approach**:

- Uses `bun:sqlite` — Bun's built-in, zero-dependency SQLite driver. No native addon compilation is needed, and all operations are synchronous, avoiding race conditions during schema initialization.
- `DB_PATH` is configurable via environment variable, which is important for deployments where the database lives on a mounted volume.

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

### .dockerignore

Save this as `.dockerignore` to keep builds clean:

```
node_modules
.git
app.db
*.md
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
COPY package.json bun.lock* bun.lockb* ./
RUN bun install --frozen-lockfile

# Copy application files
COPY . .

# Production stage (slim image)
FROM oven/bun:1.3.5-slim
WORKDIR /app

# Create data directory for SQLite persistence
RUN mkdir -p /data && chown -R bun:bun /data

# Copy production dependencies from builder
COPY --from=builder --chown=bun:bun /app/node_modules ./node_modules

# Copy application source code
COPY --from=builder --chown=bun:bun /app/index.ts .
COPY --from=builder --chown=bun:bun /app/schema.sql .

# Switch to non-root user
USER bun

# Expose port
EXPOSE 3000

# Healthcheck using Bun (no dependency on wget/curl in slim image)
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD bun -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Start the application
CMD ["bun", "index.ts"]
```

**Notes**:

- Uses official Bun Docker images.
- Copies both `bun.lock` (modern text format) and `bun.lockb` (legacy binary format) to support either lockfile.
- `HEALTHCHECK` uses Bun's built-in `fetch` — no reliance on `wget` or `curl` which may not exist in the slim image.
- A `/data` directory is created for volume-mounted SQLite persistence in production.

### Local Docker Testing

1. Build: `docker build -t bun-fastify-app .`
2. Run: `docker run -p 3000:3000 bun-fastify-app`
3. Test as above (DB initializes inside container at `/app/app.db` by default).

## 3. Deployment to Fly.io

Fly.io requires a `fly.toml` config and a volume for SQLite persistence (`app.db`).

**Important**: SQLite supports only a single writer. Do not scale beyond 1 instance per database file. If you need multi-instance scaling, consider LiteFS or an external database.

### Step 1: Prepare fly.toml

Generate or create `fly.toml`:

```toml
app = "bun-fastify-sqlite"  # Replace with your unique app name
primary_region = "iad"      # Choose closest region: fly regions list

[build]
  dockerfile = "Dockerfile"

[env]
  DB_PATH = "/data/app.db"

[http_service]
  internal_port = 3000
  force_https = true
  auto_stop_machines = true
  auto_start_machines = true
  min_machines_running = 0

[mounts]
  source = "sqlite_data"
  destination = "/data"
```

**Key**: `[mounts]` persists `/data` (containing `app.db`). The volume is mounted at `/data` — not `/app` — to avoid masking the application code. The `DB_PATH` environment variable tells the app where to write the database file.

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
- SSH for debugging if needed: `flyctl ssh console`.

**Persistence Note**: Volume ensures `app.db` survives deploys/restarts (see Fly.io docs/community for SQLite: https://community.fly.io/t/deploying-machines-with-sqlite-db-on-a-volume/12774).

## 4. Deployment to Oracle Cloud Infrastructure (OCI)

Uses OCI Container Registry (OCIR) for images and Container Instances for runtime (serverless). Optional block volume for persistence.

### Step 1: Setup OCIR

1. Login to OCI Console → Developer Services → Container Registry.
2. Create repo: e.g., `bun-fastify-sqlite` (in your compartment/region).
3. Note repo URL: `<region>.ocir.io/<tenancy-namespace>/bun-fastify-sqlite` (replace placeholders).

### Step 2: Build and Push Image

1. Auth Docker:
   ```bash
   docker login <region>.ocir.io -u '<tenancy-namespace>/<oci-username>'
   ```
   Use an Auth Token (generated in OCI Console → Identity → Users → Auth Tokens) as the password.
2. Tag:
   ```bash
   docker tag bun-fastify-app <region>.ocir.io/<tenancy-namespace>/bun-fastify-sqlite:latest
   ```
3. Push:
   ```bash
   docker push <region>.ocir.io/<tenancy-namespace>/bun-fastify-sqlite:latest
   ```

### Step 3: Deploy Container Instance

1. OCI Console → Developer Services → Container Instances → Create Container Instance.
   - **Image**: `<region>.ocir.io/<tenancy-namespace>/bun-fastify-sqlite:latest`
   - **Container Name**: `bun-app`
   - **Port**: 3000 (TCP, public if needed).
   - **Resources**: 1 OCPU, 1GB RAM (free tier friendly).
   - **Environment Variables**: `DB_PATH=/data/app.db`
   - **Persistence** (optional for SQLite):
     - Attach Block Volume (create 50GB BV): Mount at `/data` (not `/app`, to avoid masking the application code).
   - **Restart Policy**: Always.
2. Create → Note public IP/DNS.

CLI Alternative:

```bash
oci container-instances container-instance create \
  --compartment-id <compartment-ocid> \
  --display-name "bun-app" \
  --shape CI.Standard.A1.Flex \
  --shape-config '{"ocpus": 1, "memoryInGBs": 1}' \
  --containers '[{
    "displayName": "app",
    "imageUrl": "<region>.ocir.io/<tenancy-namespace>/bun-fastify-sqlite:latest",
    "environmentVariables": {"DB_PATH": "/data/app.db"}
  }]' \
  --vnics '[{
    "subnetId": "<subnet-ocid>"
  }]' \
  --availability-domain <your-ad>
```

**Note**: The CLI command uses the `oci container-instances container-instance` command group. You will also need to configure VCN Security Lists or Network Security Groups to allow inbound TCP traffic on port 3000.

### Step 4: Verify

- Get endpoint: OCI Console → Container Instance → Access (e.g., `http://<public-ip>:3000/health`).
- Test `/health` and `/users`.
- Logs: Console or `oci container-instances container get-logs`.
- Scale/Delete via Console/CLI.

**Persistence Note**: Use Block Volume mounted at `/data` for `app.db`. Schema auto-initializes on first start. See OCI docs: https://docs.oracle.com/en-us/iaas/container-instances/home.htm.

## Troubleshooting

- **DB Empty**: Schema runs on first start; check logs and verify the `DB_PATH` environment variable points to the mounted volume.
- **Ports**: Ensure firewall/VCN security rules allow inbound traffic on port 3000.
- **Permission Denied on DB**: Ensure the `/data` directory is writable by the `bun` user (UID 1000 in official images).
- **Costs**: Fly.io free tier; OCI always-free Container Instance (limits apply).
- **Updates**: Rebuild image, push to registry, and redeploy.

This completes the deployment. The app is live on both platforms.
