# Face retry, schedule latency and navigation implementation plan

**Goal:** Reduce the wait between face retry cycles to 30 seconds, remove avoidable schedule creation latency, and fix stale/empty data after returning to web/mobile pages.

**Architecture:** Keep the existing face policy, modular monolith, authorization, database transactions and release rules. Fix shared request lifecycle/navigation utilities where evidence points to a common cause. No new infrastructure or schema changes planned.

**Tech Stack:** TypeScript/Express/Prisma, React Router, Expo Router, existing Node/Python services.

**Branch:** `fix/face-retry-schedule-navigation` from the current develop checkout.

## Task 1 — 30-second wait between retry cycles

Files: `be/soes-be/src/config/index.ts`, `.env.example`, local ignored `.env`, retry policy/scope tests under `src/modules/student-face/services`, `docs/face-verification-deployment.md`.

1. Verify that the reported 120 seconds is the cooldown after the first three failures, not AWS session duration or a recognition threshold.
2. Set the configured/default cooldown to 30 seconds; retain retry counts, liveness/similarity thresholds, session TTL and manual review rules.
3. Run `node --require ts-node/register/transpile-only --test src/modules/student-face/services/face-retry.policy.test.ts src/modules/student-face/services/face-retry-scope.test.ts` and backend typecheck/build.
4. Review diff; commit task separately. Never commit `.env`.

## Task 2 — Schedule creation latency

Initial files: teacher schedule service/repository, central `exam-schedules` service/repository, `notifications.service.ts`, teacher/admin schedule hooks/forms and blockchain verification service.

1. Trace teacher and admin submit paths; distinguish API creation time, integrity/chain verification, notification fan-out and frontend refresh time.
2. Measure read-only stages or isolated fixtures; do not create real schedules/notifications merely for benchmarking.
3. Remove verified redundant work, batch queries/notifications where equivalent, preserve conflict checks, integrity checks, persisted results and error behavior.
4. Test the shared paths and concurrency cases appropriate to the change; build backend/frontend if touched. Record measured limits instead of promising instant completion.
5. Review and commit task separately.

## Task 3 — Return-navigation data loading

Initial files: teacher `useTeacherExams.ts`, shared frontend request/cache hooks, route lifecycle utilities, mobile equivalents identified by targeted search, and `mobile/soes-mobile/AGENTS.md`.

1. Reproduce entering a list, entering a detail, returning using in-app and browser/device back, and rapidly navigating away during a request.
2. Inspect cancellation/deduplication/cache invalidation/focus behavior. Prevent stale completions or permanently loading states without adding global polling.
3. Add focused browser/mobile lifecycle regression coverage, test failed requests and subject/filter changes. Use authorized API fixtures where possible.
4. Run relevant frontend lint/build/browser tests and mobile typecheck/lint. Read versioned Expo guidance before changing navigation APIs.
5. Review and commit task separately; preserve unrelated files and existing student data.

## Execution record

- Initial workspace contains only unrelated untracked `measure-learning-ai.ts`, `docs/erd`, `outputs`, `research`; exclude them from commits.
- Task 1: completed. Default/example/local FACE_COOLDOWN_SECONDS set to 30. Seven retry tests and backend build passed. Recognition thresholds and retry counts unchanged; local .env excluded from commit.
- Task 2: completed. Teacher creation no longer repeats the local hash query immediately before full local/stored/on-chain verification. Notification recipients use one atomic Prisma createManyAndReturn batch; a 200-recipient fixture verifies one batch rather than 200 per-recipient transactions. Admin password hashing and mandatory blockchain verification run concurrently; serializable conflict/integrity validation is retained. RPC provider is reused, and teacher/admin creation stage timings are logged without private content. Backend build and targeted schedule/notification/integrity tests pass.
- Read-only local baseline: duplicate local hash 58 ms and full blockchain verification 1,567 ms. After provider reuse, independent cold/warm verification samples were 2,133/765 ms, both VALID. RPC variability means these are not a controlled speedup claim or an end-to-end schedule benchmark. No real schedules/notifications were created for the measurement. Docker PostgreSQL/Redis had been stopped and were started for read-only verification; Judge0 was not started.
- Task 3: completed within the verified route scope. Web teacher exams use the existing account-scoped query cache (two-minute inactive retention), show cached rows immediately on return, and refetch on mount. Shared client pagination clamps the active page after filtering. Mobile teacher lists (exams, courses, question bank), invigilation, notifications, dashboards, student subjects and course/detail data hooks refresh on route focus and invalidate stale completions on blur. Existing rows remain visible during teacher-list refreshes. No global polling or changes to editors, camera/face logic or AI drafts.
- Task 3 files: frontend DataTable, useAccountQuery, useTeacherExams and return-navigation browser fixture/spec; mobile useCourseDetail, useStudentDashboard, useStudentSubjects, useTeacherDashboard, useTeacherInvigilation, useTeacherNotifications, TeacherCoursesPage, TeacherExamsPage, TeacherQuestionBankPage. Duplicate detail-hook imports were removed; dashboard request failures are handled instead of becoming unhandled rejections.
- Task 3 validation: frontend production build and full ESLint passed; three Playwright regressions passed (browser Back with delayed API, filtering from page two, failed refresh preserving cache followed by successful retry). Mobile TypeScript and changed-file ESLint passed. Browser fixture establishes cached rendering before the delayed response; no numeric end-to-end speedup is claimed. No physical iOS/Android device was available, so native Back/focus behavior remains a device QA limitation; this is not a claim of exhaustive runtime testing of every screen. Existing large-bundle build warnings remain outside this change.
- CI follow-up: reproduced intermittent failure in the failed-refresh browser test. It navigated Back immediately after clicking the detail link without waiting for the detail view to render. Added observable detail-view and API-call assertions, without sleeps, timeout increases or production changes. The repaired case passed 20 consecutive runs; the complete browser suite passed 59 tests with 2 skipped, and changed-test ESLint passed.

## Task 4 — Additional blockchain optimization requested during implementation

- Scope: `be/soes-be/src/lib/blockchain.ts` and its focused regression tests. Reuse the RPC provider from Task 2 and combine identical in-flight verification requests. Keys include RPC URL, contract, exam ID, current hash and transaction hash. Each settled operation is removed immediately; no TTL cache of chain validity, no shared result for different content, and no skipped local hashing or chain-ID check. No contract, fee, confirmation or publishing-policy changes; no paid transactions or migrations.
- Status: completed. Validation: isolated RPC fixture verifies 20 simultaneous identical requests produce one contract read; later requests read again and detect changed hashes; different content/exams/transactions remain separate; RPC failure can recover on the next request; wrong-chain checks fail closed. Backend build and 22 related Node test entries pass, including face retry, schedule constraints, batched notifications and integrity policy. The demonstrated benefit is duplicate-call reduction under concurrency, not a measured mining-speed or end-to-end latency improvement.
- Limitations: coalescing is local to one API process; multiple replicas still verify independently. Sepolia confirmation time and upstream RPC availability remain external constraints. Rollback: revert only the blockchain optimization commit; no data changes to undo.

## Rollback

Revert only the corresponding task commit and restore its local configuration if needed. No database migration/reset is part of the plan. Test data and measurements go under ignored outputs; no secrets in reports.
