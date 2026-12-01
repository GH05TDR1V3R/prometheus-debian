# Prometheus for Debian — user guide

This is the longer manual. Start with the [README](../README.md) for a shorter overview. Architecture lives in [ARCHITECTURE.md](ARCHITECTURE.md).

## 1. What you will have after setup

- The PROMETHEUS HUD at `http://127.0.0.1:8888`
- Optional global `prometheus` command
- Private config at `~/.config/prometheus/prometheus.config.json` (that is `(your home directory)/.config/prometheus/prometheus.config.json`)
- Empty `tools/` and `logs/` folders that fill when you install modules

## 2. Install prerequisites

The installer can do this for you if you are comfortable giving it `sudo`:

```bash
sudo apt-get update
sudo apt-get install -y nodejs npm git python3 python3-venv python3-pip psmisc
node -v   # 22+ for the panel, 24 for God's Eye View
```

If Node.js is older than 22, install Node.js 24 LTS from NodeSource or [nodejs.org](https://nodejs.org/).

Optional: install the REA CLI and confirm `rea` is on your PATH.

## 3. Install PROMETHEUS

```bash
cd /path/to/project
chmod +x install.sh start.sh prometheus uninstall.sh
./install.sh
```

Then edit `(your home directory)/.config/prometheus/prometheus.config.json` and set `radar.lat` / `radar.lon` to (your latitude) / (your longitude).

Manual path without a global command:

```bash
npm install
cp prometheus.config.example.json prometheus.config.json
./start.sh
```

## 4. First run — HUD

```bash
prometheus
# or: ./start.sh
```

Open [http://127.0.0.1:8888](http://127.0.0.1:8888). Pick a module and click **Install and start**. The first install can take several minutes. Watch **Logs** for output.

## 5. Modules at a glance

Same modules as the Windows edition: God's Eye View (`:4173`, needs Node 24), OSIRIS (`:3000`), SpiderFoot (`:5001`, uses `tools/spiderfoot/venv`), tar1090 (`:8070`), public cameras, WorldCam at `http://127.0.0.1:8891/app`, and optional REA Studio (a generic example path is `/bin/ls`).

## 6. Stopping, updating, and removing

- **Stop the panel:** `Ctrl+C` in the terminal that started it.
- **Stop one module:** use **Stop** in the HUD (`fuser` from the `psmisc` package is used to free ports).
- **Reinstall a module:** delete `tools/<name>` and click **Install and start** again.
- **Remove the global command:** `./uninstall.sh`
- **Remove user config:** `rm -rf ~/.config/prometheus`
- **Remove the app:** also delete the project folder, including `tools/` and `logs/`.

## 7. Safety checklist

- [ ] The HUD is opened at `http://127.0.0.1:8888`
- [ ] Port 8888 and the module ports are not published
- [ ] User config and any `tools/*/.env` files stay off git
- [ ] OSINT and REA features are used only on authorized targets
