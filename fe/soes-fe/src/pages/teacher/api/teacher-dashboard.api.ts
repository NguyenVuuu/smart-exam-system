import { getTeacherProctorAssignments } from './teacher-courses.api'
import { getTeacherLiveProctoringViolations } from './teacher-exams.api'

export async function getDashboardMonitoring() {
  const query = { page: 1, pageSize: 100, status: 'OPEN' as const }
  const first = await getTeacherProctorAssignments(query)
  const remaining = await Promise.all(Array.from({ length: Math.max(0, first.pagination.totalPages - 1) },
    (_, index) => getTeacherProctorAssignments({ ...query, page: index + 2 })))
  // A schedule may be assigned through several course offerings.
  const scheduleIds = [...new Set([first, ...remaining].flatMap((page) => page.items.map((item) => item.scheduleId)))]
  const pages = await Promise.all(scheduleIds.map((id) => getTeacherLiveProctoringViolations(id, { page: 1, pageSize: 5 })))
  const violations = [...new Map(pages.flatMap((page) => page.items).map((item) => [item.id, item])).values()]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 5)
  return {
    openScheduleCount: scheduleIds.length,
    violationCount: pages.reduce((total, page) => total + page.pagination.totalItems, 0),
    violations,
  }
}
