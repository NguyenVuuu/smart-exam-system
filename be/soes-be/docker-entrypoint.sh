#!/bin/sh
set -eu
umask 077
if [ ! -f "$SYSTEM_SETTINGS_FILE" ]; then
    mkdir -p "$(dirname "$SYSTEM_SETTINGS_FILE")"
    cp /app/default-system-settings.json "$SYSTEM_SETTINGS_FILE"
fi
exec "$@"
