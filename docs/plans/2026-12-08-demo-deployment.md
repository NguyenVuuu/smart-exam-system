# SOES single-EC2 demo deployment implementation plan

**Goal:** Package the existing API and AI Agent with PostgreSQL, Redis and Judge0 on one EC2, expose only HTTPS through soes-api.duckdns.org, and preserve a copy of the existing local database.

**Architecture:** Separate Compose project from local Docker. Caddy terminates TLS; only its ports are published. Backend settings and runtime files, PostgreSQL and AI retrieval cache persist in volumes. Judge0 retains its current image and cgroup requirements but uses a separate Redis and database. No application schema, AI prompt/model, detection thresholds or grading rules change.

**Tech Stack:** Docker Compose, Node 22, Python 3.13, PostgreSQL 16, Redis 7, Caddy 2, existing Judge0 cgv2 image; optional Vercel frontend.

## Tasks

1. Inspect runtime paths, cookies, health endpoints, build inputs and current Judge0 configuration. Preserve unrelated local files. Record deployment blockers before changing code.
2. Add be/soes-be/Dockerfile and .dockerignore, ai-agent/Dockerfile and .dockerignore, deploy/compose.yml, Caddyfile, .env.example, backend.env.example, judge0.conf.example, and minimal initialization scripts. Images must exclude credentials/backups, run API/AI unprivileged, and retain runtime settings across recreation. Build happens on EC2 rather than the lagging local machine.
3. Add Vercel SPA/auth rewrites and optional VITE_AUTH_API_URL routing in the existing Axios interceptor. Current refresh cookies are SameSite=strict: auth endpoints must be proxied through the frontend origin. Business API and Socket.IO calls stay direct to EC2, avoiding Vercel's 120-second external-proxy limit for long AI/Judge tasks. Preserve cookie security and auth logic; no separate socket config is necessary with the absolute API URL.
4. Write docs/demo-deployment.md with exact Ubuntu/PowerShell commands, initial Judge0 smoke checks, secret placement, backup/restore before migrations, TLS, Vercel, TURN/IAM prerequisites, updates and rollback. Never generate a new field/face encryption key for the restored database.
5. Validate Compose with synthetic secrets, Caddy syntax, shell syntax and Docker build inputs. Run focused tests/lint/typecheck where feasible. No heavy local build or database migration, no real student data transfer, remote infrastructure changes, paid model requests or public deployment as part of preparing files.

## Constraints and limits

- IAM role, final frontend URL and TURN relay are not yet configured/confirmed. DNS registration alone does not enable HTTPS.
- Existing Judge0 image requires privileged containers and host cgroups; this demo is not an isolation guarantee for untrusted public workloads. Verify real Java/C/C++ execution on Ubuntu 24.04 before restoring local data. One worker, bounded concurrency and memory limits are starting values, not demonstrated capacity.
- EC2 build/start, browser cookie behavior through Vercel, AWS face/liveness, NAT traversal and end-to-end performance require live validation. Do not claim them completed from configuration checks alone.
- Commit only deployment-related files. Roll back to the prior image/commit, retain volumes and restore a backup for incompatible database migrations. Never use down -v on preserved data.

## Preparation validation record

- Prepared separate Dockerfiles/allowlist build contexts, compose project, generated infrastructure secrets, private env templates, one-time settings initialization, health probes and Caddy TLS configuration. Existing local compose and system AI settings were not changed.
- Compose configuration validation with synthetic values passed without reading real env files. Caddy's actual config validator passed in a network-disabled container. Entrypoint check passed as UID 1000 on a read-only root filesystem with tmpfs state: seed once, retain subsequent settings edits. Three Python setup regressions passed (idempotence/application-key preservation, refusing partial existing secrets, invalid frontend origins).
- Frontend changed-file ESLint passed. The actual Axios browser fixture passed with and without the optional auth-proxy override; the three existing return-navigation cases also passed with the override. This verifies request routing and bearer-token preservation, not actual Vercel Set-Cookie behavior.
- The first new browser fixture had an overly broad route mock that intercepted its own /src/api module; the matcher was corrected to exact API paths before the successful routing runs.
- Pending live verification: BE/AI Docker image builds, dependency release audit, real Judge0 Java/C/C++ execution on EC2, IAM role credentials from containers, backup/restore/migrations, HTTPS issuance, deployed Vercel cookie/refresh behavior and TURN/network monitoring. No student data was copied and no server services were started by this preparation. Do not label public rollout complete.
