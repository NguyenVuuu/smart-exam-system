"""Configure an authenticated TURN relay without rotating existing application keys."""
import argparse
import ipaddress
import os
from pathlib import Path
import re
import secrets


def configure_turn(directory: Path, public_ip: str, private_ip: str) -> None:
    public = ipaddress.IPv4Address(public_ip)
    private = ipaddress.IPv4Address(private_ip)
    if not public.is_global or not private.is_private or private.is_loopback or private.is_link_local:
        raise ValueError("Expected a public IPv4 and the EC2 private IPv4")
    env_path = directory / ".env"
    original = env_path.read_text(encoding="utf-8")
    values = dict(line.split("=", 1) for line in original.splitlines()
                  if line and not line.startswith("#") and "=" in line)
    secret = values.get("TURN_SHARED_SECRET") or secrets.token_hex(32)
    if not re.fullmatch(r"[a-f0-9]{64}", secret):
        raise ValueError("TURN_SHARED_SECRET must be a generated 64-character hexadecimal secret")
    updates = {"TURN_SHARED_SECRET": secret,
               "TURN_URLS": f"turn:{public}:3478?transport=udp,turn:{public}:3478?transport=tcp"}
    lines = [line for line in original.splitlines() if line.split("=", 1)[0] not in updates]
    text = "\n".join(lines) + "\n" + "".join(f"{key}={value}\n" for key, value in updates.items())
    os.umask(0o077)
    temporary = env_path.with_suffix(".turn.tmp")
    temporary.write_text(text, encoding="utf-8")
    temporary.chmod(0o600)
    temporary.replace(env_path)
    config = f"""listening-port=3478
listening-ip={private}
relay-ip={private}
external-ip={public}/{private}
realm=soes
server-name=soes-turn
fingerprint
use-auth-secret
static-auth-secret={secret}
min-port=49160
max-port=49200
user-quota=8
total-quota=80
max-bps=1000000
bps-capacity=6000000
no-tcp-relay
no-tls
no-dtls
no-cli
no-multicast-peers
no-software-attribute
denied-peer-ip=0.0.0.0-0.255.255.255
denied-peer-ip=10.0.0.0-10.255.255.255
denied-peer-ip=127.0.0.0-127.255.255.255
denied-peer-ip=169.254.0.0-169.254.255.255
denied-peer-ip=172.16.0.0-172.31.255.255
denied-peer-ip=192.168.0.0-192.168.255.255
denied-peer-ip=224.0.0.0-255.255.255.255
denied-peer-ip=::1
denied-peer-ip=fc00::-fdff:ffff:ffff:ffff:ffff:ffff:ffff:ffff
denied-peer-ip=fe80::-febf:ffff:ffff:ffff:ffff:ffff:ffff:ffff
log-file=stdout
simple-log
pidfile=/tmp/turnserver.pid
"""
    path = directory / "turnserver.conf"
    temporary = path.with_suffix(".tmp")
    temporary.write_text(config, encoding="utf-8")
    temporary.chmod(0o600)
    temporary.replace(path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--public-ip", required=True)
    parser.add_argument("--private-ip", required=True)
    args = parser.parse_args()
    configure_turn(Path(__file__).resolve().parent, args.public_ip, args.private_ip)
    print("TURN config ready; existing secrets preserved. No secrets printed.")
