# Proctoring TURN Relay Implementation Plan

**Goal:** Restore camera and screen viewing across different networks without exposing permanent TURN secrets.

**Architecture:** Keep Socket.IO signaling and peer-to-peer media. Add authenticated backend-issued, expiring Coturn credentials and an optional Coturn Docker service on the existing EC2. Show a connected preview only after the remote video track receives media. No database or exam business rule changes.

**Tech Stack:** Express/TypeScript, React/WebRTC, Coturn, Docker Compose, Python deployment configuration, Node tests and Playwright.

### Task 1: Backend credentials
- Add `src/modules/webrtc` config service, controller, authenticated route and unit tests in `be/soes-be`.
- Return HMAC-SHA1 TURN REST credentials with a bounded lifetime; keep the shared secret server-side. Disable caching of responses.
- Keep STUN-only local development working when TURN is not configured; reject partially configured TURN.
- Run focused Node tests and TypeScript checks; commit separately.

### Task 2: Browser signaling and readiness
- Fetch `/webrtc/configuration` at session start in `fe/soes-fe/src/utils/rtc-configuration.ts` and both live hooks.
- Retain early remote ICE candidates until the remote description is ready; discard candidates from old sessions.
- Attach the preview and clear its timeout only when a live remote video track unmutes; show a useful timeout message.
- Add browser regressions for early candidates, muted tracks and timeout; run lint and TypeScript checks; commit separately.

### Task 3: Deploy and verify
- Add optional `turn` service, `configure-turn.py`, private `turnserver.conf`, bounded allocation ports/quotas and denied private peer ranges.
- Preserve existing deployment secrets and generate a TURN-only shared secret once; render public/private IP mapping.
- Add configuration tests and deployment instructions; commit separately.
- Deploy tested backend and Coturn on EC2, keeping the public frontend rollout reviewable through Git.
- Verify unauthorized API access is denied, credentials agree with Coturn and a synthetic browser video flows with relay-only ICE over both UDP and TCP.
- User adds TCP/UDP 3478 and UDP 49160–49200 inbound rules; actual two-network proctoring remains a final user check after frontend rollout.
