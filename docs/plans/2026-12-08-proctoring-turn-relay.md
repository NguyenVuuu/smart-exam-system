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

## Completed verification
- Three backend credential tests and five deployment configuration tests passed; backend Docker build and frontend TypeScript checks passed.
- Ten focused browser regressions passed: media readiness, early ICE, missing-media timeout, layout, evidence thumbnail authorization, concurrent 401 recovery and return navigation. Existing 500-row heartbeat batching also passed.
- Backend and Coturn deployed on EC2. External relay-only synthetic video decoded successfully over both UDP and TCP; anonymous allocations returned 401 and missing private configuration prevented startup.
- Added a separate grading fix: evidence thumbnails now use the same authenticated blob loading as the proctoring modal. No evidence files or scores were modified.
- Intermittent page load failure could not be reproduced after the user's report; no speculative change was made to authentication or queries.
- Remaining release step: push this branch, merge through develop/master and deploy Vercel; verify real webcam/screen viewing and grading images on the production UI.
