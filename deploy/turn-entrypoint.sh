#!/bin/sh
set -eu
config=/etc/coturn/turnserver.conf
# Never let a missing/unreadable private config start Coturn with defaults.
test -r "$config"
grep -q '^use-auth-secret$' "$config"
grep -q '^static-auth-secret=.' "$config"
exec /usr/bin/turnserver -c "$config"
