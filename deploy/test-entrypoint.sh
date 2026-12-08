#!/bin/sh
set -eu
export SYSTEM_SETTINGS_FILE=/tmp/soes-state/settings.json
sh /entrypoint.sh sh -c 'test -s "$SYSTEM_SETTINGS_FILE"'
printf '{"retained":true}\n' > "$SYSTEM_SETTINGS_FILE"
sh /entrypoint.sh grep -q retained "$SYSTEM_SETTINGS_FILE"
printf 'Settings seeded once and preserved on restart.\n'
