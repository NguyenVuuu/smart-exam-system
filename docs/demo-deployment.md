# SOES demo: one EC2 + Vercel

Target: Ubuntu 24.04 x86_64, t3.large (8 GiB RAM), 60 GiB gp3; API domain `soes-api.duckdns.org`. This is a limited demo configuration, not a capacity or sandbox-isolation guarantee. Commands marked Ubuntu run over SSH on EC2; PowerShell commands run on Windows. No Docker build is required on the Windows machine.

## Before starting

- Docker and Compose must be installed on EC2. DuckDNS A record must resolve to the current public EC2 IPv4. Remove an obsolete AAAA record. SSH is restricted to the operator's IPv4 /32; inbound TCP 80/443 is public. Do not open PostgreSQL, Redis, port 3000/8001 or Judge0 publicly.
- Use an EC2 IAM role with the existing required S3/Rekognition permissions. The two existing buckets and Rekognition collection stay in their existing AWS account/region. Require IMDSv2 and set metadata response hop limit **2** so the Docker backend can obtain role credentials. Do not paste AWS access keys into Git or chat.
- Create a Vercel project for `fe/soes-fe`, build `npm run build`, output `dist`. Record its stable production HTTPS URL, not a temporary preview. Add the public face region/identity-pool values already used locally. The frontend URL is required below for exact CORS allowlisting. Cognito authenticated-role/liveness permissions must still be configured for that identity pool.
- Keep the local database's **EXAM_ENCRYPTION_KEY**, key ID, retired decryption keys and **FACE_IMAGE_ENCRYPTION_KEY**. Generating replacements will make restored encrypted content unreadable. Preserve the same blockchain RPC/contract and AWS collection references. Keep the original local installation as a rollback source.
- Existing local files under backend `uploads`/`storage` are not in PostgreSQL. S3 files remain where they are; legacy local evidence/images require a separate protected copy into the corresponding volumes. Never assume restoring SQL also restores those files.

## 1. Obtain the deployment commit (Ubuntu)

After pushing the deployment branch, use the exact reviewed commit on EC2. Until it is merged, the example uses the feature branch, not master. No GitHub token belongs in the clone URL; use a read-only deploy key if the repository is private.

```bash
git clone https://github.com/NguyenVuuu/smart-exam-system.git
cd ~/smart-exam-system
git fetch origin
git switch --track origin/feat/production-deployment
python3 deploy/configure.py --frontend-origin https://smart-exam-system-seven.vercel.app
```

If the repository already exists, skip clone. If the branch already exists, use `git switch feat/production-deployment` then `git pull --ff-only`. The configuration command creates private infrastructure passwords once and renders `deploy/judge0.conf`. Re-running preserves passwords and existing application env files. Do not regenerate/delete deploy/.env when data volumes already exist. Default example application credentials must be replaced before startup.

## 2. Copy existing environment files (PowerShell)

Use SCP, not Git. These files contain secrets; do not print them in terminal/screenshots. The configure command must run first; it sets restrictive file permissions. Adjust the local project path if needed.

```powershell
scp -i "D:\KLTN\soes-demo-key.pem" "D:\KLTN\smart-exam-system\be\soes-be\.env" ubuntu@52.197.134.143:/home/ubuntu/smart-exam-system/deploy/backend.env
scp -i "D:\KLTN\soes-demo-key.pem" "D:\KLTN\smart-exam-system\ai-agent\.env" ubuntu@52.197.134.143:/home/ubuntu/smart-exam-system/deploy/ai-agent.env
```

Ubuntu: remove workstation-only AWS profile selection so the SDK can use the EC2 role. If local env contains explicit AWS access keys/session credentials or `AWS_EC2_METADATA_DISABLED=true`, remove those assignments with a private editor after the role is attached. Do not disable face verification to hide a credentials error.

```bash
cd ~/smart-exam-system
chmod 600 deploy/.env deploy/backend.env deploy/ai-agent.env deploy/judge0.conf
sed -i '/^AWS_PROFILE=/d; /^AWS_SDK_LOAD_CONFIG=/d' deploy/backend.env
sudo docker compose --env-file deploy/.env -f deploy/compose.yml config --quiet
```

Compose overrides database/Redis/Judge addresses, the shared agent secret, process mode and the API public URL. Model and face thresholds remain selected by the existing configuration. Do not run plain `docker compose up`: that selects the LOCAL compose file. Always pass `--env-file deploy/.env -f deploy/compose.yml`.

## 3. Build and test Judge0 before copying student data (Ubuntu)

Build sequentially to reduce peak memory on t3.large. Judge0's image is large; pulling/building happens on EC2. A single worker and two backend in-flight Judge calls are initial limits, not measured throughput. The privileged cgroup setup matches the current project and must be tested on this host.

```bash
sudo docker compose --env-file deploy/.env -f deploy/compose.yml build api
sudo docker compose --env-file deploy/.env -f deploy/compose.yml build ai-agent
sudo docker compose --env-file deploy/.env -f deploy/compose.yml build judge0-server
sudo docker compose --env-file deploy/.env -f deploy/compose.yml up -d judge0-db judge0-redis judge0-server judge0-workers
sudo docker compose --env-file deploy/.env -f deploy/compose.yml ps
sudo docker compose --env-file deploy/.env -f deploy/compose.yml run --rm --no-deps -T --entrypoint node api - < deploy/smoke-judge.mjs
```

Expected: PASS for C, C++ and Java, with an initial check that unauthenticated submissions access returns 401. If startup is still in progress, inspect `logs --tail=80 judge0-server judge0-workers` and retry the smoke check after readiness. Do not change the host kernel/cgroup settings blindly or move real data until all three compile/execute. The Judge services use the host cgroup namespace to match their host cgroup mount on this EC2; private cgroup namespaces caused isolate to fail writing cgroup.procs. The derived Judge image retains the existing cgv2 implementation and only silences upstream startup scripts' environment dumps. Judge containers have no published ports and use their own PostgreSQL/Redis on an internal network. `privileged` and the host cgroup mount remain host-isolation risks: use this only for an access-controlled demo, never an untrusted public code runner.

## 4. Backup local PostgreSQL (PowerShell)

Ensure the local PostgreSQL container is running and source data is the intended database. This reads the database and writes a separate backup; it does not delete local data. Capture a consistent dump while avoiding concurrent schema changes. Do NOT pipe a binary pg_dump through Windows PowerShell redirection.

```powershell
docker exec soes-postgres pg_dump -U postgres -d soes_db_refactor -Fc -f /tmp/soes-demo.dump
if ($LASTEXITCODE -ne 0) { throw 'Database backup failed' }
docker cp soes-postgres:/tmp/soes-demo.dump D:\KLTN\soes-demo.dump
if ($LASTEXITCODE -ne 0) { throw 'Copying database backup failed' }
Get-FileHash D:\KLTN\soes-demo.dump -Algorithm SHA256
scp -i "D:\KLTN\soes-demo-key.pem" "D:\KLTN\soes-demo.dump" ubuntu@52.197.134.143:/home/ubuntu/soes-demo.dump
```

Verified source for this project is localhost:5433/soes_db_refactor from the local backend DATABASE_URL. Do not assume the older soes_db contains current application data. Use the actual user/database from the local configuration if they differ. Set POSTGRES_DB in deploy/.env to the intended EC2 database name before its first initialization; Compose uses that same name for API, migrations and health checks. Treat backups as private data; do not place them in the Git checkout or share them in chat.

## 5. Restore into a fresh EC2 database, then migrate (Ubuntu)

Only for the first deployment into an **empty** database. If EC2 already has application data, stop here, create a server backup and prepare a separate restore target. The commands intentionally do not use `--clean` or drop any database. The app stays stopped during restore/migration.

```bash
chmod 600 ~/soes-demo.dump
sha256sum ~/soes-demo.dump
sudo docker compose --env-file deploy/.env -f deploy/compose.yml up -d postgres redis
sudo docker compose --env-file deploy/.env -f deploy/compose.yml exec -T postgres pg_isready -U soes -d soes_db_refactor
sudo docker compose --env-file deploy/.env -f deploy/compose.yml exec -T postgres psql -U soes -d soes_db_refactor -Atc "SELECT count(*) FROM pg_tables WHERE schemaname='public';"
```

Compare SHA256 with Windows; table count must be **0**. If not zero, do not restore over it. Once confirmed empty:

```bash
sudo docker compose --env-file deploy/.env -f deploy/compose.yml exec -T postgres pg_restore --single-transaction --exit-on-error --no-owner --no-acl -U soes -d soes_db_refactor < ~/soes-demo.dump
sudo docker compose --env-file deploy/.env -f deploy/compose.yml --profile tools run --rm migrate
```

If either command fails, do not start the app. Inspect the error; do not mark migrations applied or reset a database to bypass it. No `prisma db push`, `migrate dev`, reset or seed is part of this deployment.

## 6. Start API, AI and HTTPS (Ubuntu)

```bash
sudo docker compose --env-file deploy/.env -f deploy/compose.yml up -d
sudo docker compose --env-file deploy/.env -f deploy/compose.yml ps
sudo docker compose --env-file deploy/.env -f deploy/compose.yml logs --tail=60 api ai-agent caddy
curl --fail https://soes-api.duckdns.org/ready
```

Caddy obtains/renews the certificate automatically when DNS and ports 80/443 are correct. Readiness only verifies its declared dependencies; it does not prove Gemini, S3, face matching or code execution work. Follow with one authorized request for each feature. API/AI run as non-root; the system-settings directory is persisted, seeded from the committed JSON only when empty. Admin changes survive recreation. A new image does not overwrite existing volume settings: change existing runtime settings through the admin page. AI uses one Uvicorn worker and persists the existing SQLite vector cache without modifying retrieval logic.

## 7. Configure Vercel

Root `fe/soes-fe`; build `npm run build`; output `dist`. Use a stable production URL matching FRONTEND_ORIGIN. Set:

```text
VITE_API_URL=https://soes-api.duckdns.org/api
VITE_AUTH_API_URL=/api
VITE_AWS_FACE_REGION=ap-northeast-1
VITE_AWS_FACE_IDENTITY_POOL_ID=<existing public identity pool ID>
VITE_FACE_VERIFICATION_BASE_URL=https://smart-exam-system-seven.vercel.app
```

The committed vercel.json proxies only `/api/auth/*` to the API and rewrites SPA deep links to index.html. Auth requests use the frontend origin so existing Secure/HttpOnly/SameSite=Strict refresh cookies remain usable without changing auth rules. Other APIs and Socket.IO use the absolute EC2 URL directly; this avoids Vercel's 120-second proxy limit for long AI/Judge requests. New frontend origins require updating deploy/.env and recreating api; no wildcard CORS. A separate backend-served hostname for WebSocket is not needed.

Test login, refresh/reload, logout, invalid auth, deep-link refresh, API authorization, long AI requests and Socket.IO on the actual public URLs. A local route-mock test is not proof of cross-domain browser deployment behavior.

## 8. Before demonstrating monitoring

- For monitoring across different networks, configure the optional authenticated Coturn service below. The frontend fetches expiring credentials from `/api/webrtc/configuration`; never put `TURN_SHARED_SECRET` in Vercel or `VITE_*` variables.
- Verify browser camera/screen permission, AWS face liveness/collection access, S3 upload/view/delete, blockchain verification, save/reconnect/deadline/force-submit, score release and appeals with demo accounts.
- Existing local Cognito/face config cannot simply refer to localhost on the deployed website or phone. Mobile requires an updated API URL and a new build when its public env changes.
- Watch `docker stats` during concurrent code execution and API requests. No capacity claim is made for this EC2 until measured. If compilation starves the app, reduce simultaneous submissions or resize the instance.

## Update, backup and rollback

Before migrations, stop writes and back up the EC2 database (write inside the container then `docker cp` via the container ID), plus deploy secrets/settings/uploads/storage volumes. Keep backups encrypted and outside the checkout. Retain old Docker images with commit tags; do not repeatedly overwrite the only rollback tag. For changes without migrations, build a new IMAGE_TAG and recreate api/ai-agent; settings and data volumes remain. For incompatible migrations, restoring an application image alone is insufficient: restore its compatible database backup in a separate target and validate before switching.

Never run `docker compose down -v`, volume prune or system prune --volumes on this stack. Stopping EC2 stops compute billing but EBS and other resources may still incur charges. Public IPv4 may change after Stop/Start: update DuckDNS before using HTTPS again. Configure automated DNS updates only with a private DuckDNS token, never in Git. The deployment files do not configure CI auto-deploy or perform a migration on push.

## References and validation status

For the exam IP warnings update, migration order and real-network acceptance checks, see [Exam IP monitoring](exam-ip-monitoring.md).

- Docker startup/health ordering: https://docs.docker.com/compose/how-tos/startup-order/
- Caddy automatic HTTPS/reverse proxy: https://caddyserver.com/docs/automatic-https
- Vercel proxy timeout: https://vercel.com/docs/limits#proxied-request-timeout
- Existing Judge0 image: https://hub.docker.com/r/mrkushalsm/judge0

Preparation is separate from public rollout. Record image builds, real Judge0 smoke execution, database restore/migrations, HTTPS, AWS IAM, Vercel cookies and TURN/network results here as each is actually verified. Do not mark them successful based only on configuration validation.

### Live checks — 2026-12-08

- API and AI images built on EC2. Corrected Judge host cgroup namespace and verified real C/C++/Java compilation and execution, plus rejection of unauthenticated submissions. Startup environment dumps are suppressed; Judge-only credentials were replaced while preserving its data volumes.
- The API container successfully retrieved `soes-demo-ec2-role` through IMDSv2, queried location/version listing for both configured S3 buckets and described the configured Rekognition collection. `deploy/smoke-aws.mjs` performs these read-only checks without printing credentials, object names or biometric data. Workstation AWS credential/profile assignments were removed only from EC2 deploy/backend.env; local env and application encryption keys were retained.
- Database transfer: the initial instructions named the older local soes_db. Before API startup, the actual backend DATABASE_URL was checked and identified localhost:5433/soes_db_refactor. A new verified dump of that database was restored atomically into a separate EC2 soes_db_refactor, leaving the first legacy copy unused and untouched. Source and destination matched: 47 users, 40 students, 92 questions, 111 exams and 67 applied migrations. No migrations remained for the correct source. Local data was not changed. POSTGRES_DB in EC2 deploy/.env selects the correct target consistently.
- API and AI started; public HTTPS /ready returned ready with database and Redis true. The production Vercel /api/auth/refresh-token returned 404 at this check, so the frontend still needs the new auth rewrite and matching build environment deployed.
- These checks do not yet prove S3 write/delete, face liveness or Gemini generation. Actual Vercel login/refresh, browser workflow validation and TURN monitoring remain pending.
