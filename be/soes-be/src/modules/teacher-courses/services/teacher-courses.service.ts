import { toPagination } from '../../../utils/pagination'
import * as repo from '../repositories/teacher-courses.repository'
import type { CourseCollectionQuery, ProctorAssignmentsQuery, TeacherCoursesQuery } from '../validators/teacher-courses.validator'
import { toProctorAssignmentDto, toTeacherCourseDto } from '../mappers/teacher-course.mapper'
import { ConflictError, NotFoundError, ValidationError } from '../../../errors/AppError'
import { toTeacherCourseDetailDto } from '../mappers/teacher-course.mapper'
import { computeScheduleStatus } from '../../exam-schedules/mappers/exam-schedule.mapper'
import { storageBuckets } from '../../../config/storage'
import { downloadBufferFromBucket, removeObjectsFromBucket, uploadBufferToBucket } from '../../../services/storage.service'
import { notifyCourseStudents } from '../../notifications/notifications.service'
import { toCourseMaterialDto } from '../mappers/teacher-course.mapper'

export async function list(teacherId: string, query: TeacherCoursesQuery) {
  const [[total, items], semesters] = await Promise.all([
    repo.listTeacherCourses(teacherId, query),
    repo.listSemesterOptions(),
  ])
  return {
    items: items.map(toTeacherCourseDto),
    pagination: toPagination(query.page, query.pageSize, total),
    semesterOptions: semesters,
    currentSemesterId: semesters.find(({ status }) => status === 'ACTIVE')?.id ?? null,
  }
}

export async function listProctorAssignments(teacherId: string, query: ProctorAssignmentsQuery) {
  const semesterOptions = await repo.listSemesterOptions()
  const currentSemesterId = semesterOptions.find(({ status }) => status === 'ACTIVE')?.id ?? null
  const selectedSemesterId = query.semesterId ?? currentSemesterId
  if (query.semesterId && !semesterOptions.some(({ id }) => id === query.semesterId)) {
    throw new ValidationError('Semester not found')
  }

  const { total, rows, teacherUserId, summary } = await repo.listProctorAssignments(
    teacherId,
    { ...query, semesterId: selectedSemesterId ?? undefined },
  )
  return {
    items: rows.map((row) => toProctorAssignmentDto(row, teacherId, teacherUserId)),
    pagination: toPagination(query.page, query.pageSize, total),
    semesterOptions,
    currentSemesterId,
    selectedSemesterId,
    summary,
  }
}

export async function get(teacherId: string, courseOfferingId: string) {
  const course = await repo.findTeacherCourseDetail(teacherId, courseOfferingId)
  if (!course) throw new NotFoundError('Course offering not found')
  return toTeacherCourseDetailDto(course)
}

export async function listStudents(teacherId: string, courseOfferingId: string, query: CourseCollectionQuery) {
  const [total, rows] = await repo.listCourseStudents(teacherId, courseOfferingId, query)
  return {
    items: rows.map(({ id, student, enrolledAt }) => ({
      id, studentId: student.id, studentCode: student.studentCode,
      fullName: student.user.fullName, email: student.user.email, enrolledAt,
    })),
    pagination: toPagination(query.page, query.pageSize, total),
  }
}

export async function listExams(teacherId: string, courseOfferingId: string, query: CourseCollectionQuery) {
  const [total, rows] = await repo.listCourseExams(teacherId, courseOfferingId, query)
  return {
    items: rows.map(({ examSchedule }) => ({
      scheduleId: examSchedule.id, examId: examSchedule.exam.id, title: examSchedule.exam.title,
      totalPoints: Number(examSchedule.exam.totalPoints), startTime: examSchedule.startTime,
      endTime: examSchedule.endTime,
      status: computeScheduleStatus(examSchedule.status, examSchedule.startTime, examSchedule.endTime),
    })),
    pagination: toPagination(query.page, query.pageSize, total),
  }
}

export async function getGradebook(teacherId: string, courseOfferingId: string, query: CourseCollectionQuery) {
  const data = await repo.getCourseGradebook(teacherId, courseOfferingId, query)
  if (!data) throw new NotFoundError('Course offering not found')
  const attempts = new Map<string, number | null>()
  for (const attempt of data.attempts) {
    const scheduleId = attempt.examSchedule.makeupOfScheduleId ?? attempt.examScheduleId
    const key = `${attempt.studentId}:${scheduleId}`
    const isMakeup = Boolean(attempt.examSchedule.makeupOfScheduleId)
    // Nếu có cả hai bài, điểm dự phòng là điểm hiệu lực.
    if (!attempts.has(key) || isMakeup) {
      attempts.set(key, attempt.totalScore === null ? null : Number(attempt.totalScore))
    }
  }
  const maxScores = new Map(data.schedules.map(({ id, exam }) => [id, Number(exam.totalPoints)]))
  const students = data.enrollments.map(({ student }) => {
    const scores = Object.fromEntries(
      data.schedules.map(({ id }) => [id, attempts.get(`${student.id}:${id}`) ?? null]),
    )
    const normalized = Object.entries(scores).flatMap(([scheduleId, score]) => {
      const max = maxScores.get(scheduleId) ?? 0
      return score === null || !max ? [] : [(score / max) * 10]
    })
    return {
      studentId: student.id, studentCode: student.studentCode, fullName: student.user.fullName, scores,
      averageScore: normalized.length
        ? Number((normalized.reduce((sum, score) => sum + score, 0) / normalized.length).toFixed(2))
        : null,
    }
  })
  return {
    assessments: data.schedules.map(({ id, title, exam, resultsPublishedAt }) => ({
      scheduleId: id, title, type: exam.type, totalPoints: Number(exam.totalPoints),
      resultsPublished: Boolean(resultsPublishedAt),
    })),
    students,
    pagination: toPagination(query.page, query.pageSize, data.total),
  }
}
export async function uploadMaterials(
  teacherId: string,
  courseOfferingId: string,
  files: Express.Multer.File[],
) {
  if (!files.length) throw new ValidationError('At least one material file is required')

  const course = await repo.findTeacherCourseScope(teacherId, courseOfferingId)
  if (!course) throw new NotFoundError('Course offering not found')

  const fileNames = files.map((file) => file.originalname.trim())
  const uniqueNames = new Set(fileNames.map((fileName) => fileName.toLowerCase()))
  if (uniqueNames.size !== fileNames.length) throw new ConflictError('Duplicated file names in upload request')

  const existing = await repo.findCourseMaterialsByNames(courseOfferingId, fileNames)
  if (existing.length) throw new ConflictError(`Material already exists: ${existing[0].fileName}`)

  const storedFiles = await Promise.all(
    files.map((file) => uploadBufferToBucket(
      storageBuckets.courseMaterials,
      file,
      `course-offerings/${encodeURIComponent(course.code)}/materials`,
    )),
  )

  try {
    const materials = await repo.createCourseMaterials(storedFiles.map((file) => ({
      title: file.originalName.trim(),
      fileName: file.originalName,
      objectName: file.objectName,
      fileSize: file.fileSize,
      contentType: file.contentType,
      storagePath: file.storagePath,
      checksum: file.checksum,
      storageProvider: 'S3',
      aiEnabled: false,
      courseOfferingId,
      uploaderId: teacherId,
    })))

    const dtos = materials.map(toCourseMaterialDto)
    await notifyCourseStudents(
      courseOfferingId,
      `Tài liệu mới · ${course.code}`,
      `Giảng viên vừa đăng ${fileNames.length} tài liệu mới: ${fileNames.slice(0, 3).join(', ')}${fileNames.length > 3 ? '...' : ''}`,
      { link: `/student/course-offerings/${courseOfferingId}` },
    ).catch(() => undefined)
    return dtos
  } catch (error) {
    await removeObjectsFromBucket(
      storageBuckets.courseMaterials,
      storedFiles.map((f) => f.objectName),
    ).catch(() => undefined)
    throw error
  }
}

async function requireCourseMaterial(teacherId: string, courseOfferingId: string, materialId: string) {
  const material = await repo.findTeacherCourseMaterial(teacherId, courseOfferingId, materialId)
  if (!material) throw new NotFoundError('Material not found')
  return material
}

export async function downloadMaterial(teacherId: string, courseOfferingId: string, materialId: string) {
  const material = await requireCourseMaterial(teacherId, courseOfferingId, materialId)
  if (material.storageProvider !== 'S3') {
    throw new NotFoundError('The stored file is not available for this local material')
  }

  return {
    fileName: material.fileName,
    contentType: material.contentType,
    buffer: await downloadBufferFromBucket(storageBuckets.courseMaterials, material.storagePath),
  }
}

export async function removeMaterial(teacherId: string, courseOfferingId: string, materialId: string) {
  const material = await requireCourseMaterial(teacherId, courseOfferingId, materialId)

  if (material.storageProvider === 'S3') {
    await removeObjectsFromBucket(storageBuckets.courseMaterials, [material.storagePath])
  }
  await repo.deleteCourseMaterial(material.id)

  return { id: material.id, removed: true }
}

export async function toggleMaterialAi(
  teacherId: string,
  courseOfferingId: string,
  materialId: string,
  aiEnabled: boolean,
) {
  await requireCourseMaterial(teacherId, courseOfferingId, materialId)
  await repo.updateCourseMaterialAiEnabled(teacherId, courseOfferingId, materialId, aiEnabled)
  return { id: materialId, aiEnabled }
}
