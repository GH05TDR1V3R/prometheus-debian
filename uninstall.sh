#!/usr/bin/env bash
# PROMETHEUS uninstaller — removes the global command only
echo "Removing the global PROMETHEUS symlink..."
if [ -f "/usr/local/bin/prometheus" ]; then
    if [ -w "/usr/local/bin" ]; then
        rm -f /usr/local/bin/prometheus
    else
        sudo rm -f /usr/local/bin/prometheus
    fi
    echo "Removed /usr/local/bin/prometheus."
fi

echo "To delete your private config: rm -rf ~/.config/prometheus"
echo "That path is (your home directory)/.config/prometheus"
echo "To delete downloaded tools and logs, remove the tools/ and logs/ folders in the project."
echo "Uninstall finished."
