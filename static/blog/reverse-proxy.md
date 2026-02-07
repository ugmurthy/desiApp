---
title: Reverse Proxy with Cloudflare.
date: 2026-02-07
author: desiApp
excerpt: Learn how to setup a reverse proxy with Cloudflare Tunnel to expose your local Vite dev server to external access.
readTime: 5
---

# Reverse Proxy with Cloudflare Tunnel: Expose Local Vite Dev Server to External Access

## Overview

A **reverse proxy** is a server that sits between clients (e.g., your iPhone browser) and your internal server (e.g., your laptop's Vite dev server), forwarding external requests to the internal service securely. **Cloudflare Tunnel** (powered by `cloudflared`) is an ideal solution for this scenario. It creates secure outbound tunnels from your local machine to Cloudflare's global network, exposing your local dev server (running on `http://localhost:5173` or similar via `npm vite dev --host 0.0.0.0`) to the public internet **without port forwarding, firewalls, or public IPs**.

Key benefits:

- Free for basic use (including TryCloudflare for quick testing).
- Secure (HTTPS by default, no inbound ports open).
- Alternative to Ngrok.
- Supports custom domains for persistent access.

This guide covers **two methods**:

1. **Quick Start (No Account/Domain Needed)**: Temporary `*.trycloudflare.com` URL.
2. **Persistent Setup (Custom Domain)**: Requires free Cloudflare account and domain.

**Scenario Fit**: Your Vite server binds to `0.0.0.0` (all interfaces), making it accessible locally. Cloudflare Tunnel connects outbound to proxy traffic.

## Prerequisites

- Laptop running Vite dev server: `npm vite dev --host 0.0.0.0` (note the port, e.g., `5173`, from console output like `Local:   http://localhost:5173/`).
- iPhone with browser (Safari/Chrome).
- **For Quick Start**: None.
- **For Persistent Setup**:
  - Free [Cloudflare account](https://dash.cloudflare.com/sign-up).
  - A domain added to Cloudflare (e.g., `example.com`; change nameservers if needed).

## Method 1: Quick Start with TryCloudflare (Temporary URL, No Account)

Perfect for one-off testing from your iPhone.

1. **Install `cloudflared`**:
   - **macOS (Homebrew)**: `brew install cloudflared`
   - **Linux**: Download from [Cloudflare](https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/install-and-setup/tunnel-guide/local/#download-cloudflared):
     ```
     wget -q https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64.deb
     sudo dpkg -i cloudflared-linux-amd64.deb
     ```
   - **Windows**: Download EXE from GitHub releases and add to PATH.
   - Verify: `cloudflared version`

2. **Start Vite Server**:

   ```bash
   npm vite dev --host 0.0.0.0
   ```

   Note the local URL (e.g., `http://localhost:5173`).

3. **Create and Run Tunnel**:

   ```code
   cloudflared tunnel --url http://localhost:5173
   ```

   - This auto-creates a random `*.trycloudflare.com` URL (e.g., `https://abc123.trycloudflare.com`).
   - Output shows the public URL—copy it.

4. **Access from iPhone**:
   - Open browser on iPhone (outside network).
   - Visit the `*.trycloudflare.com` URL.
   - Your Vite app loads securely.

5. **Stop**: Ctrl+C in both terminals.

**Note**: URL changes on restart. Use for dev previews.

## Method 2: Persistent Setup with Custom Domain (Recommended for Ongoing Use)

Requires Cloudflare account for reliable, custom URLs (e.g., `dev.example.com`).

1. **Install `cloudflared`** (same as above).

2. **Authenticate**:

   ```
   cloudflared tunnel login
   ```

   - Opens browser; log in to Cloudflare. Authorizes your machine.

3. **Start Vite Server** (same as above; note port).

4. **Create Tunnel**:

   ```
   cloudflared tunnel create vite-dev-tunnel
   ```

   - Outputs Tunnel ID and credentials JSON (save `~/.cloudflared/<tunnel-id>.json`).

5. **Create DNS Route** (replace `dev.example.com` with your subdomain):

   ```
   cloudflared tunnel route dns vite-dev-tunnel dev.example.com
   ```

   - Adds CNAME in Cloudflare DNS dashboard (Zero Trust > Access > Tunnels).

6. **Configure Ingress Rules**:
   Create `~/.cloudflared/config.yml`:

   ```yaml
   tunnel: vite-dev-tunnel
   credentials-file: ~/.cloudflared/<TUNNEL-ID>.json # From step 4

   ingress:
     - hostname: dev.example.com
       service: http://localhost:5173 # Your Vite port
     - service: http_status:404
   ```

7. **Run Tunnel**:

   ```
   cloudflared tunnel --config ~/.cloudflared/config.yml run
   ```

   - Or `cloudflared tunnel run vite-dev-tunnel`.

8. **Access from iPhone**:
   - Visit `https://dev.example.com` (HTTPS auto-enabled).
   - Verify in Cloudflare Dashboard > Zero Trust > Networks > Tunnels.

9. **Make Persistent** (optional):
   - Run as service: See [Cloudflare docs](https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/install-and-setup/tunnel-guide/local/manage-tunnels/#run-as-a-service).

## Verification and Troubleshooting

- **Check Tunnel Status**:
  ```
  cloudflared tunnel list
  ```
- **Logs**: Tunnel output shows requests.
- **Vite HMR**: Works over Tunnel (WebSocket support).
- **Common Issues**:
  | Issue | Fix |
  |-------|-----|
  | Port mismatch | Use exact port from Vite output (e.g., `:3000`). |
  | Auth fails | Re-run `cloudflared tunnel login`. |
  | DNS not propagating | Wait 5-10 min; check Cloudflare DNS tab. |
  | HTTPS errors | Ensure `http://localhost:PORT` (Tunnel adds TLS). |
  | Firewall | No inbound ports needed (outbound only). |
- **iPhone Test**: Clear cache; use Incognito.

## Cleanup

- Quick: Stop processes.
- Persistent:
  ```
  cloudflared tunnel delete vite-dev-tunnel
  ```
  Remove DNS CNAME.

This setup securely proxies your local Vite server via Cloudflare, accessible from any iPhone browser worldwide. For advanced configs (e.g., auth), see [Cloudflare Tunnel Docs](https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/).
