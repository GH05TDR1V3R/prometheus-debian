# Prometheus for Debian — architecture

This document describes how the Debian edition is put together. For install and usage, see the [README](../README.md) and the [user guide](USER_GUIDE.md).

![Architecture overview](images/architecture.png)

SVG: [architecture.svg](architecture.svg). Flow: [flow.svg](flow.svg) and [images/how-it-works.png](images/how-it-works.png).

## Goals

- Give analysts one local HUD for several OSINT and geospatial tools.
- Download those tools on demand instead of vendoring them (and their secrets) in this repo.
- Bind the panel and proxies to `127.0.0.1`.
- Keep coordinates and API keys out of the public tree.

## High-level diagram

```mermaid
flowchart TB
  HUD[src/server.js — HUD on 127.0.0.1:8888]
  Mgr[src/manager.js]
  HUD --> Mgr
  HUD --> Cams[src/cameras.js]
  HUD --> Frame[src/frame-proxy.js]
  HUD --> Web[src/web-proxy.js :8891]
  HUD --> REA[src/rea-bridge.js]
  Mgr --> GEV[tools/gods-eye-view]
  Mgr --> OSIRIS[tools/osiris]
  Mgr --> SF[tools/spiderfoot]
  Mgr --> Radar[src/tar1090.js + tools/tar1090]
```

## Control plane

`src/server.js` serves `src/public/` and a small JSON API (`/api/services`, `/api/cameras`, `/api/rea/*`). The listen address is **127.0.0.1**. `PORT` or `prometheus.config.json` selects the port (default 8888).

`src/manager.js` starts, stops, and (on first use) installs each module. Install uses `git clone --depth 1` when Git is available, otherwise a GitHub ZIP extracted with `tar`. Tools live in `tools/` and logs in `logs/`; both are gitignored.

## Modules

| Module | Port | Upstream (downloaded on demand) |
| --- | --- | --- |
| God's Eye View | 4173 | `bilawalsidhu/gods-eye-view` (needs Node.js 24) |
| OSIRIS | 3000 | `simplifaisoul/osiris` |
| SpiderFoot | 5001 | `smicallef/spiderfoot` (Python 3.11/3.12 venv) |
| tar1090 | 8070 | `wiedehopf/tar1090` + `tar1090-db`, served by `src/tar1090.js` with public ADS-B feeds |

SpiderFoot requirement pins for `lxml`, `cryptography`, and `pyOpenSSL` are relaxed into `requirements-prometheus.txt` so current Python can install them.

## Built-in services

- Public cameras: open Castle Rock 511 sources in `src/cameras.js` (Alberta, Florida, Idaho, Georgia, Nevada).
- WorldCam: `src/web-proxy.js` on `127.0.0.1:8891`.
- Frame proxies: each module port + 10000, stripping `X-Frame-Options` / `frame-ancestors` so the HUD can embed the UI.
- REA Studio: `src/rea-bridge.js` calls a `rea` binary if it is on `PATH`. Allowed verbs: `analyze`, `decompile`, `inspect-js`, `capabilities`.

## Configuration

`install.sh` can seed `(your home directory)/.config/prometheus/prometheus.config.json`. `src/config.js` loads, in order:

1. `prometheus.config.json` in the project root, if present
2. `(your home directory)/.config/prometheus/prometheus.config.json`, if present
3. Built-in defaults: port `8888`, radar `lat: 0`, `lon: 0`, `radiusNm: 250`

`0, 0` are generic placeholders for (your latitude) and (your longitude). The example file is `prometheus.config.example.json`. The real config file is gitignored.

## Trust boundaries

- The HUD is a local operator UI, not a multi-user product.
- Downloaded tools may prompt for their own API keys in `tools/*/.env`. Never commit those files.
- Model, OSINT, and reverse-engineering output can be wrong or sensitive. Use only authorized targets.
