# Exam IP monitoring

## Behavior

- ONLINE allows entry and network changes. IP_CHANGED and SHARED_IP are recorded for proctor review only. Neither event automatically changes scores, submits or invalidates an attempt.
- CAMPUS checks allowedIpRanges before starting or resuming an attempt. An unmatched or unavailable address receives HTTP 403 with a Vietnamese message. A network change outside the allowed range during an ongoing attempt creates a HIGH IP_CHANGED warning; the heartbeat and exam continue.
- The server derives all IP observations from Express req.ip. Student request bodies cannot supply the observed address or create either IP warning type.
- Matching supports strict IPv4 and IPv6 singleton addresses, CIDR and inclusive ranges. IPv4-mapped IPv6 addresses normalize to IPv4. Multiple rules can be entered with commas; both schedule validators validate and store separate rules. Reversed ranges, mixed-family ranges, invalid masks, ambiguous IPv4 forms and IPv6 scope identifiers are rejected.
- Shared IP is checked on entry, resume, an IP change or return after a heartbeat timeout. Peers must be different students in the same schedule, IN_PROGRESS, before deadline and have a recent heartbeat. Loopback addresses are excluded from shared-IP checks during local development.
- Each attempt/address produces at most one SHARED_IP record. IP_CHANGED records actual transitions, without repeating the same current address on every heartbeat. Transaction-scoped PostgreSQL locks serialize concurrent observations; history and session IP commit together. Existing warnings record the peer count at detection time.
- A shared public IP is common behind Wi-Fi, NAT, carrier NAT or VPN. It is a review signal, not proof of cheating. The observed address identifies network egress, not an individual device or a private LAN address.
- Teacher sessions show persistent IP warning counts and realtime toasts with IP metadata. Admin overview receives IP warnings only after an active backoffice account with MONITORING_VIEW joins its protected monitoring room; the open detail modal also updates.
- GET /api/system-settings/client-ip requires TEACHER, DEPARTMENT_HEAD, EDUCATION_OFFICER or ADMIN and uses Cache-Control: no-store. The form action appends the current address without removing previously entered rules. For a campus rule, press it while connected to the campus network.

## Existing AWS configuration

The deployed business API path is browser → Caddy → Express on EC2. deploy/compose.yml already sets TRUST_PROXY=1 and does not publish Express directly. No new AWS service, port, security group rule or IAM permission is needed.

Keep req.ip and the configured proxy trust boundary. Do not manually choose the leftmost X-Forwarded-For entry. Do not change TRUST_PROXY to 2 just because a CDN is added: first verify every ingress path and trusted proxy. Auth requests proxied through Vercel do not determine exam heartbeat IPs; use the direct API origin for exam operations and client-ip.

## Update after pushing and merging this branch into master

Run on Ubuntu when no exam is active, since replacing API disconnects sockets briefly. Keep existing private deployment env files and data volumes.

```bash
cd ~/smart-exam-system
git fetch origin
git switch master
git pull --ff-only origin master

sudo docker compose --env-file deploy/.env -f deploy/compose.yml build api
sudo docker compose --env-file deploy/.env -f deploy/compose.yml --profile tools run --rm --no-deps migrate
sudo docker compose --env-file deploy/.env -f deploy/compose.yml up -d --no-deps --wait api
curl --fail https://soes-api.duckdns.org/ready
```

Migration 20261209030000_exam_ip_warnings only adds two enum values. Complete migration before running the updated API. Do not use migrate reset, db push, volume deletion or down -v. A rollback to older code does not remove enum values or warning records: older clients may display an unfamiliar type, so check compatibility before rolling back.

Vercel should deploy the merged master commit. There is no new frontend environment variable. EC2 does not automatically update when GitHub receives a push.

For local development, install updated backend dependencies, run `npx prisma generate` and `npx prisma migrate deploy` from be/soes-be with DATABASE_URL pointing at the intended local database, then restart BE/FE. No AWS configuration is needed for local testing.

## Acceptance checks on the deployed network

1. On both teacher and education-officer forms, click “Lấy IP hiện tại”. Verify the address belongs to the current network. Existing rules stay intact; failed requests can be retried.
2. Create CAMPUS with an address that does not match the student's network. Starting/resuming receives 403. Correct the range and confirm entry succeeds. Also try CIDR and a range boundary.
3. Start ONLINE using two different student accounts on the same Wi-Fi. Each active attempt receives one SHARED_IP record and the teacher/admin views receive the warning without a page refresh. Repeated heartbeats must not inflate counts.
4. During ONLINE, switch one student from Wi-Fi to cellular. The next successful heartbeat creates IP_CHANGED with old/new IP. The countdown, answers and attempt status continue normally. Reconnect the proctor and verify stored history and badge persist.
5. During CAMPUS, change to an outside network after starting. Expect a HIGH warning while the ongoing exam continues. A subsequent start/resume from that network remains blocked.

Automated coverage includes proxy spoofing, address parsing, campus/online policy, server-only warning types, heartbeat request context, concurrent deduplication, stale peers, monitoring permission checks, additive migration preservation, current-IP field recovery and realtime metadata/badges. These tests do not replace the real Wi-Fi/cellular acceptance checks above.
