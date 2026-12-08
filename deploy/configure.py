"""Create demo infrastructure secrets once, without touching application keys."""

import argparse
import os
from pathlib import Path
import re
import secrets
from string import Template
from urllib.parse import urlparse


SECRET_KEYS = (
    "POSTGRES_PASSWORD", "REDIS_PASSWORD", "JUDGE_POSTGRES_PASSWORD",
    "JUDGE_REDIS_PASSWORD", "JUDGE_SECRET_KEY_BASE", "JUDGE_API_TOKEN",
    "AI_AGENT_SHARED_SECRET",
)


def configure(directory: Path, frontend_origin: str) -> None:
    if any(character.isspace() for character in frontend_origin):
        raise ValueError("Frontend origin must not contain whitespace")
    origin = urlparse(frontend_origin)
    if origin.scheme != "https" or not origin.hostname or origin.path not in ("", "/"):
        raise ValueError("Frontend origin must be an HTTPS origin without a path")
    if origin.query or origin.fragment or origin.username or origin.password:
        raise ValueError("Frontend origin must not include credentials, query or fragment")

    env_path = directory / ".env"
    source = env_path if env_path.exists() else directory / ".env.example"
    values = dict(line.split("=", 1) for line in source.read_text(encoding="utf-8").splitlines()
                  if line and not line.startswith("#") and "=" in line)
    domain = values.get("API_DOMAIN", "")
    if not re.fullmatch(r"[a-zA-Z0-9.-]+", domain):
        raise ValueError("API_DOMAIN must be a DNS hostname")
    for name in SECRET_KEYS:
        if not values.get(name):
            if env_path.exists():
                raise ValueError(f"Existing deployment is missing {name}; refusing to rotate secrets")
            values[name] = secrets.token_hex(64 if name == "JUDGE_SECRET_KEY_BASE" else 32)
        if not re.fullmatch(r"[0-9a-f]{64,128}", values[name]):
            raise ValueError(f"{name} must contain only generated hexadecimal characters")
    values["FRONTEND_ORIGIN"] = frontend_origin.rstrip("/")
    os.umask(0o077)
    env_path.write_text("".join(f"{key}={value}\n" for key, value in values.items()), encoding="utf-8")
    template = (directory / "judge0.conf.example").read_text(encoding="utf-8")
    config_path = directory / "judge0.conf"
    config_path.write_text(Template(template).substitute(values), encoding="utf-8")
    for path in (env_path, config_path):
        path.chmod(0o600)
    for name in ("backend.env", "ai-agent.env"):
        path = directory / name
        if not path.exists():
            path.write_text((directory / f"{name}.example").read_text(encoding="utf-8"), encoding="utf-8")
        path.chmod(0o600)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--frontend-origin", required=True)
    arguments = parser.parse_args()
    configure(Path(__file__).resolve().parent, arguments.frontend_origin)
    print("Deployment config ready. Copy existing backend/agent .env files before starting. Secrets were not printed.")
