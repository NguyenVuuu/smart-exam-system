# Exam IP monitoring implementation plan

**Goal:** Enforce configured campus networks on entry and give proctors persistent, realtime IP warnings without interrupting online exams.

**Architecture:** Use Express trusted-proxy request context, a shared IP parser, existing ExamSession/Violation records and the existing proctoring event. No new tables or AWS resources. Work on refactor/ui-consistency-responsive as requested.

**Tech Stack:** Express, TypeScript, ipaddr.js, Prisma/PostgreSQL, React, Socket.IO.

### Task 1: Network parsing and schedule validation
- Add `be/soes-be/src/utils/ip-address.ts` and unit tests for IPv4/IPv6, mapped addresses, CIDR, ranges and malformed input.
- Normalize request context and validate both schedule validators using one shared Zod schema.
- Test trusted proxy chains and forged headers. Commit this task separately.

### Task 2: Server-derived IP observations
- Add IP_CHANGED and SHARED_IP through an additive enum migration.
- Add repository transactions to serialize observations, update session IP, exclude stale peers and deduplicate warnings.
- Enforce CAMPUS before start/resume; observe IP at entry/resume/heartbeat. Emit existing violation events after commit.
- Reserve new types for server use; do not submit, invalidate or change grades automatically.
- Add authenticated no-store client-IP endpoint for schedule managers.
- Test campus policy, online continuation, shared peers, concurrent observations and event payloads. Generate Prisma and run backend checks. Commit separately.

### Task 3: Forms and proctor UI
- Add shared network input with current-IP action to teacher/admin forms, preserving their styles.
- Update violation types, Vietnamese labels, filters, details/export and realtime badges/toasts.
- Run frontend typecheck/lint/build and relevant browser regression tests. Commit separately.

### Task 4: Deployment and verification
- Document migration-before-code deployment on EC2 + Caddy, Vercel update and four real-network acceptance scenarios.
- Check complete diff and tests; commit documentation separately.
- Do not deploy to a live exam server as part of local implementation.

## Implementation status

- Network parser, trusted request context and both schedule validators implemented and committed.
- Additive enum migration, server observations, campus entry guard, protected current-IP endpoint and monitoring permission checks implemented.
- Shared teacher/admin network field, IP labels/metadata, realtime toasts and persistent teacher badge counts implemented.
- Validation: 255 backend tests in the full run; additional monitoring-access, heartbeat-context and migration tests passed separately. Five browser tests passed, including IP fields, warning deduplication, batched heartbeats and attempt realtime. Backend TypeScript and frontend build passed; final frontend lint/typecheck results are recorded in the completion report.
- Deployment instructions saved in docs/exam-ip-monitoring.md. No live database, EC2 deployment or real cellular network test was performed as part of this implementation.
