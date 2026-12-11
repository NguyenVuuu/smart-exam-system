export function resolveStudentNotificationLink(
  link?: string | null,
  title?: string | null,
  content?: string | null,
): string | null {
  if (link) {
    // /student/course-offerings/{courseId}/exam-schedules/{scheduleId}/result?attemptId=...
    const resultMatch = link.match(/course-offerings\/([^/]+)\/exam-schedules\/([^/?]+).*[?&]attemptId=([^&]+)/)
    if (resultMatch) {
      return `/(app)/(student)/course/${resultMatch[1]}/exam/${resultMatch[2]}/result?attemptId=${resultMatch[3]}`
    }

    // /student/course-offerings/{courseId}/exam-schedules/{scheduleId}
    const examMatch = link.match(/course-offerings\/([^/]+)\/exam-schedules\/([^/?]+)/)
    if (examMatch) {
      return `/(app)/(student)/course/${examMatch[1]}/exam/${examMatch[2]}`
    }

    // /student/course-offerings/{courseId}/posts/{postId}
    const postMatch = link.match(/course-offerings\/([^/]+)\/posts\/([^/?]+)/)
    if (postMatch) {
      return `/(app)/(student)/course/${postMatch[1]}/post/${postMatch[2]}`
    }

    // /student/course-offerings/{courseId}
    const courseMatch = link.match(/course-offerings\/([^/?]+)/)
    if (courseMatch) {
      return `/(app)/(student)/course/${courseMatch[1]}`
    }

    // /student/scores
    if (link.includes('/scores')) return '/(app)/(student)/scores'

    // /student/exams → danh sách ca thi trong subjects
    if (link.includes('/exams')) return '/(app)/(student)/subjects'

    // /student/subjects
    if (link.includes('/subjects')) return '/(app)/(student)/subjects'

    // /student/notifications
    if (link.includes('/notifications')) return null
  }

  const text = `${title ?? ''} ${content ?? ''}`.toLowerCase()
  if (text.includes('điểm')) return '/(app)/(student)/scores'
  if (text.includes('bài thi') || text.includes('ca thi') || text.includes('lịch thi')) return '/(app)/(student)/subjects'
  return null
}
