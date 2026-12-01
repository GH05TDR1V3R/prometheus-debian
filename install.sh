#!/usr/bin/env bash
# PROMETHEUS — installer for Debian / Ubuntu
set -e

GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${BLUE}"
echo "   PROMETHEUS"
echo "   Installer for Debian / Ubuntu"
echo -e "${NC}"

SCRIPT_DIR="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")" && pwd)"
cd "$SCRIPT_DIR"

NODE_MAJOR=0
if command -v node >/dev/null 2>&1; then
    NODE_MAJOR=$(node -v | cut -d'.' -f1 | tr -d 'v')
fi

if [ "$NODE_MAJOR" -lt 22 ]; then
    echo -e "${YELLOW}[!] Node.js 22+ is required for the panel (Node.js 24 LTS is needed for God's Eye View).${NC}"
    echo -e "    Current: $(node -v 2>/dev/null || echo 'none'). Installing Node.js 24 LTS..."
    sudo apt-get update
    sudo apt-get install -y curl ca-certificates gnupg
    curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
    sudo apt-get install -y nodejs
fi

echo -e "${BLUE}[*] Installing system packages (git, python3, psmisc for fuser)...${NC}"
sudo apt-get update
sudo apt-get install -y git python3 python3-venv python3-pip psmisc tar ca-certificates

echo -e "${GREEN}[+] Node.js detected: $(node -v)${NC}"

echo -e "${BLUE}[*] Installing Node.js dependencies...${NC}"
npm install --no-audit --no-fund

chmod +x "$SCRIPT_DIR/prometheus" "$SCRIPT_DIR/start.sh" "$SCRIPT_DIR/uninstall.sh"

echo -e "${BLUE}[*] Linking the 'prometheus' command into /usr/local/bin...${NC}"
sudo ln -sf "$SCRIPT_DIR/prometheus" /usr/local/bin/prometheus

USER_CONFIG_DIR="$HOME/.config/prometheus"
mkdir -p "$USER_CONFIG_DIR"
if [ ! -f "$USER_CONFIG_DIR/prometheus.config.json" ] && [ -f "$SCRIPT_DIR/prometheus.config.example.json" ]; then
    cp "$SCRIPT_DIR/prometheus.config.example.json" "$USER_CONFIG_DIR/prometheus.config.json"
    echo -e "${GREEN}[+] Created $USER_CONFIG_DIR/prometheus.config.json from the example.${NC}"
    echo -e "    Set radar.lat and radar.lon to (your latitude) and (your longitude)."
fi

echo -e "\n${GREEN}============================================================${NC}"
echo -e "${GREEN}Installation finished.${NC}"
echo -e "Start the panel with:  ${BLUE}prometheus${NC}   or   ${BLUE}./start.sh${NC}"
echo -e "Open http://127.0.0.1:8888  — do not publish that port."
echo -e "Private config: ${BLUE}$USER_CONFIG_DIR/prometheus.config.json${NC}"
echo -e "That path is (your home directory)/.config/prometheus/prometheus.config.json"
echo -e "============================================================\n"
