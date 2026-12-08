# Camera and screen relay on the demo EC2

The API only forwards WebRTC signaling. For restrictive NAT, Coturn relays encrypted browser media on the existing EC2. The shared secret stays in `deploy/.env` and `deploy/turnserver.conf`; the authenticated API issues HMAC credentials valid for at most six hours. The browser fetches credentials for each new viewing session. No Prisma change or data migration is required.

## Configure once on Ubuntu

In the EC2 security group, retain SSH/HTTP/HTTPS and add inbound TCP 3478, UDP 3478 and UDP 49160–49200 from `0.0.0.0/0`. Do not open database or Redis ports.

```bash
cd ~/smart-exam-system
python3 deploy/configure-turn.py --public-ip 52.197.134.143 --private-ip 172.31.11.243
sudo docker compose --env-file deploy/.env -f deploy/compose.yml --profile turn up -d turn
sudo docker compose --env-file deploy/.env -f deploy/compose.yml build api
sudo docker compose --env-file deploy/.env -f deploy/compose.yml up -d --no-deps api
```

Deploy the corresponding frontend commit to Vercel. No new Vercel environment variables are required. The existing `VITE_RTC_ICE_SERVERS` override remains available for local development, but the backend's TURN configuration takes precedence.

If EC2's public IP changes after stop/start, rerun `configure-turn.py` with the new public IP, update DuckDNS, then recreate `turn` and `api`. The script preserves the TURN shared secret and all existing application/database keys. Files containing secrets are ignored by Git and written with mode 0600.

## Verification

- A request to `/api/webrtc/configuration` without authentication must return 401.
- The authenticated response must include UDP and TCP TURN URLs, an expiring username and credential; it must not contain the shared secret. Responses use `Cache-Control: no-store`.
- `deploy/smoke-turn.mjs` accepts the short-lived configuration through stdin and requires the frontend's Playwright Chromium and Vite fixture server on port 5174. It sends only synthetic canvas video and asserts decoded frames with relay-only ICE, once over UDP and once over TCP. Never print the input or save it in Git.
- Final acceptance: use student/teacher browsers on two different networks and verify webcam, screen share, stop/reopen and evidence capture. A `track` event or Socket.IO connection alone is not proof of incoming video.

## Capacity and limitations

Coturn is limited to 128 MiB, 0.5 CPU, eight allocations per temporary username, 80 total allocations, a 41-port relay range and 6 MB/s aggregate bandwidth. This targets a small demo; monitor before larger concurrent exams. Allocation ports can limit concurrency before the user quota is reached.

Only authenticated TURN is enabled. Private, link-local, metadata, loopback and multicast peer destinations are denied. `no-tcp-relay` disables RFC 6062 peer-side TCP allocations; browser-to-TURN TCP on 3478 still works with normal UDP relay allocations.

This setup offers TURN/UDP and TURN/TCP on 3478. Networks allowing only TLS on 443 require a separate TURN/TLS endpoint and certificate setup; Caddy already owns 443 for the API. Media remains protected by WebRTC DTLS-SRTP while relayed. Do not disable authentication or private-peer restrictions to make a test pass.

References: [Coturn Docker deployment](https://github.com/coturn/coturn/blob/master/docker/coturn/README.md), [Coturn REST authentication](https://github.com/coturn/coturn/blob/master/README.turnserver).
