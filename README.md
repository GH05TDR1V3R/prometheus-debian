<p align="center">
  <img src="docs/images/logo.png" alt="Prometheus logo" width="160">
</p>

# Prometheus for Debian

A local, unified OSINT and intelligence command center. One web HUD on port `8888` installs, starts, and displays God's Eye View, OSIRIS, SpiderFoot, tar1090 radar, open traffic cameras, a WorldCam proxy, and an optional REA Studio panel.

[![License: MIT](https://img.shields.io/badge/License-MIT-39d0ff.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-22%2B%20(24%20for%20God's%20Eye%20View)-339933.svg?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Platform](https://img.shields.io/badge/platform-Debian%20%2F%20Ubuntu-A81D33.svg?logo=debian&logoColor=white)](#requirements)
[![HUD](https://img.shields.io/badge/HUD-127.0.0.1%3A8888-7cffb0.svg)](#usage)

<p align="center">
  <img src="docs/images/hero-banner.png" alt="Prometheus Debian edition — hero banner">
</p>

## Table of contents

- [Overview](#overview)
- [Features](#features)
- [Screenshots](#screenshots)
- [Architecture](#architecture)
- [How it works](#how-it-works)
- [Project structure](#project-structure)
- [Requirements](#requirements)
- [Installation](#installation)
- [Configuration](#configuration)
- [Usage](#usage)
  - [Quick start](#quick-start)
  - [Command and script reference](#command-and-script-reference)
- [Troubleshooting / FAQ](#troubleshooting--faq)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)
- [Disclaimer](#disclaimer)
- [Further reading](#further-reading)

## Overview

PROMETHEUS is a first-party Node.js panel that you run on a machine you control. It does **not** ship third-party tool trees. The first time you click **Install and start** on a module, the manager clones or downloads that project from GitHub into `tools/` and installs it. Later starts reuse the local copy.

The HUD and the bundled proxies listen on **127.0.0.1**. Open [http://127.0.0.1:8888](http://127.0.0.1:8888). Do not publish the panel or the module ports; there is no login.

A longer walkthrough is in [docs/USER_GUIDE.md](docs/USER_GUIDE.md). Design details are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Features

- **Single-tab and Quad-View HUD** — one module at a time, or four live panes (globe, events, radar, OSINT).
- **On-demand modules** — God's Eye View (`:4173`), OSIRIS (`:3000`), SpiderFoot (`:5001`), tar1090 (`:8070`).
- **Public cameras** — open 511 traffic-camera feeds, no subscription.
- **WorldCam proxy** — `127.0.0.1:8891` so the live globe can be embedded in the HUD.
- **REA Studio** — optional bridge to a `rea` CLI on your PATH, for authorized reverse-engineering work only.
- **Start all / Stop all** and live logs in the panel.
- **Local-only binds** and gitignored `tools/`, `logs/`, and `prometheus.config.json`.

## Screenshots

Hero banner, architecture map, and start-up flow:

<p align="center">
  <img src="docs/images/hero-banner.png" alt="Hero banner" width="900">
</p>
<p align="center">
  <img src="docs/images/architecture.png" alt="Architecture diagram" width="900">
</p>
<p align="center">
  <img src="docs/images/how-it-works.png" alt="How a module starts" width="900">
</p>

SVG versions: [docs/architecture.svg](docs/architecture.svg) and [docs/flow.svg](docs/flow.svg).

## Architecture

```mermaid
flowchart LR
  You[You] --> HUD[Web HUD :8888]
  HUD --> Mgr[Service manager]
  Mgr --> Tools[tools/ on disk]
  Tools --> GEV[God's Eye View :4173]
  Tools --> OSIRIS[OSIRIS :3000]
  Tools --> SF[SpiderFoot :5001]
  Tools --> Radar[tar1090 :8070]
  HUD --> Cams[Public cameras]
  HUD --> WC[WorldCam proxy :8891]
  HUD --> REA[REA Studio]
```

The panel binds `127.0.0.1`. Frame proxies listen on `service port + 10000` so third-party UIs can appear in HUD iframes. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## How it works

1. You start the panel and open `http://127.0.0.1:8888`.
2. You choose a module and click **Install and start** (first time) or **Start**.
3. The manager fetches the upstream GitHub repo into `tools/` (git, or ZIP + tar).
4. The tool process listens on localhost.
5. The HUD shows it through a local frame proxy, with logs in the Logs view.

<p align="center">
  <img src="docs/images/how-it-works.png" alt="Five-step module start flow" width="900">
</p>

## Project structure

```text
.
├── install.sh              # Debian/Ubuntu installer
├── uninstall.sh            # Removes the /usr/local/bin/prometheus symlink
├── start.sh                # Install deps if needed, then run the panel
├── prometheus              # Launcher used by the global command

├── package.json
├── prometheus.config.example.json
├── .env.example
├── LICENSE
├── src/
│   ├── server.js          # HUD API and static files
│   ├── config.js          # Settings loader
│   ├── manager.js         # Download, install, start, stop
│   ├── tar1090.js         # Public ADS-B feed adapter
│   ├── cameras.js         # Open 511 camera aggregator
│   ├── frame-proxy.js     # Iframe-friendly local proxies
│   ├── web-proxy.js       # WorldCam proxy
│   ├── rea-bridge.js      # Optional REA CLI
│   └── public/            # HUD, cameras page, styles
├── tools/                 # Created at runtime, gitignored
├── logs/                  # Created at runtime, gitignored
└── docs/
```

## Requirements

- **Debian or Ubuntu** (or a close derivative)
- **Node.js 22 or later** for the panel (**Node.js 24 LTS** for God's Eye View)
- **Python 3.11 or 3.12**, `python3-venv`, and `pip` if you use SpiderFoot
- **git**, **tar**, and **psmisc** (`fuser`) — `install.sh` can install these
- **sudo** only if you want the installer to add packages or a `/usr/local/bin/prometheus` symlink
- **Optional:** a `rea` command on your PATH for REA Studio

## Installation

### Option A — installer (recommended)

```bash
chmod +x install.sh start.sh prometheus uninstall.sh
./install.sh
```

The script checks or installs Node.js 24, installs `git`, `python3`, `python3-venv`, `python3-pip`, and `psmisc`, runs `npm install`, symlinks `prometheus` into `/usr/local/bin`, and seeds `~/.config/prometheus/prometheus.config.json` from the example if that file does not exist yet.

Edit `(your home directory)/.config/prometheus/prometheus.config.json` and set the radar coordinates, then run `prometheus`.

### Option B — manual install

```bash
sudo apt-get update
sudo apt-get install -y nodejs npm git python3 python3-venv python3-pip psmisc
# If node is older than 22, install Node.js 24 LTS from NodeSource or nodejs.org.
npm install
cp prometheus.config.example.json prometheus.config.json
# or: mkdir -p ~/.config/prometheus && cp prometheus.config.example.json ~/.config/prometheus/prometheus.config.json
chmod +x start.sh prometheus
./start.sh
```

Do not commit `.env` or a `prometheus.config.json` that contains (your latitude) and (your longitude). Do not publish port `8888`.

## Configuration

Copy `prometheus.config.example.json` to the config path below and edit it.

The loader looks at the project file first, then the user config directory:

| Path | Purpose |
| --- | --- |
| `prometheus.config.example.json` | Shipped example (safe defaults) |
| `prometheus.config.json` | Optional private copy in the project |
| `~/.config/prometheus/prometheus.config.json` | User config — `(your home directory)/.config/prometheus/prometheus.config.json` |

| Field | Purpose |
| --- | --- |
| `port` | HUD port (default `8888`). You can also set `PORT` in `.env`. |
| `radar.lat` | (your latitude) — generic default is `0` |
| `radar.lon` | (your longitude) — generic default is `0` |
| `radar.radiusNm` | Radar radius in nautical miles (max 250) |

God's Eye View and OSIRIS may create their own `.env` / `.env.local` under `tools/` from *their* examples the first time you install them. Those files are not part of this repository. Fill only what you use.

## Usage

### Quick start

```bash
chmod +x install.sh start.sh prometheus uninstall.sh
./install.sh
# edit ~/.config/prometheus/prometheus.config.json
prometheus
```

Then:

- Click a module and **Install and start** (first time) or **Start**.
- Use **Quad-View** for four panes at once.
- Open **Logs** to watch install output.
- Optional: point REA Studio at a file you are allowed to inspect and run `analyze`.

### Command and script reference

| Command | What it does |
| --- | --- |
| `./install.sh` | Check or install Node.js 24 and system packages, `npm install`, symlink `/usr/local/bin/prometheus`, seed user config from the example |
| `./uninstall.sh` | Remove the `/usr/local/bin/prometheus` symlink. Prints how to delete `~/.config/prometheus` yourself |
| `./start.sh` | `npm install` if needed, then `exec node src/server.js` |
| `./prometheus` / `prometheus` | Resolve the script path (follows symlinks) and run the panel |
| `npm install` | Install the panel's Node.js dependencies |
| `npm start` | Run `node src/server.js` |
| `node src/server.js` | Same as `npm start` |

**While the panel is running**

| Action | Where |
| --- | --- |
| HUD | `http://127.0.0.1:8888` |
| Module UIs | `127.0.0.1` on ports 4173, 3000, 5001, 8070, 8891 (and frame proxies at port + 10000) |
| Stop | `Ctrl+C` in the terminal that started the panel, or **Stop all** in the HUD |

## Troubleshooting / FAQ

**The dashboard does not open.** Confirm the process is running and visit `http://127.0.0.1:8888`, not a LAN or public IP.

**God's Eye View fails to install.** It needs Node.js 24. Check `node -v` and the Logs view.

**SpiderFoot fails to install.** You need Python 3.11 or 3.12 plus a working venv (`python3-venv` on Debian).

**The radar is empty or centered in the ocean.** The shipped default coordinates are `0, 0` (placeholders for (your latitude) and (your longitude)). Edit the config and restart.

**Can I copy my already-downloaded `tools/` folder?** Yes, locally. Do not commit it. Third-party trees can contain `.env` files with secrets.

**Are the OSINT and REA tools for attacking systems?** No. Use them only on targets and files you are authorized to work on.

**`prometheus: command not found`.** Run `./install.sh` or call `./start.sh` from the project folder.

**`install.sh` asks for sudo.** That happens if Node.js is missing or it needs to write `/usr/local/bin`. You can use the manual install and `./start.sh` instead.

**`fuser: command not found` when stopping a module.** Install `psmisc` (`sudo apt install psmisc`).

## Roadmap

- Optional localhost-only toggle already default; keep tightening tool binds
- Health checks and clearer Node 24 detection in the HUD
- A fully unprivileged Debian install path that never requires `sudo`
- Extra tests around the service manager

## Contributing

1. Keep secrets and personal data out of the tree. Use placeholders such as `(your latitude)`.
2. Prefer English for user-facing text and new documentation.
3. Do not vendor `tools/` or commit `.env` / `prometheus.config.json` with real coordinates or keys.
4. Open a pull request with a short description and how you tested it.

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE).

Copyright (c) 2026 GH05TDR1V3R

Third-party modules remain under their own licenses once downloaded into `tools/`.

## Disclaimer

This software is provided "as is", without warranty of any kind. It can install software, run processes, and call external APIs. You are responsible for how you run it and which systems you point it at.

The dashboard is unauthenticated and must stay on localhost.

OSINT modules, public camera feeds, and REA Studio are only for work you are authorized to perform. Do not use this project to attack, probe, or access systems without permission.

## Further reading

- [docs/USER_GUIDE.md](docs/USER_GUIDE.md)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [docs/architecture.svg](docs/architecture.svg) / [docs/images/architecture.png](docs/images/architecture.png)
- [docs/flow.svg](docs/flow.svg) / [docs/images/how-it-works.png](docs/images/how-it-works.png)
