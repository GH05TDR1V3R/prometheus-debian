#!/usr/bin/env bash
# Start PROMETHEUS from the project directory
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR"

if [ ! -d "node_modules/express" ]; then
    echo "Installing PROMETHEUS dependencies..."
    npm install --no-audit --no-fund
fi

exec node src/server.js "$@"
