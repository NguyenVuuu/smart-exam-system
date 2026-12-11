import bcrypt from "bcrypt";
import { logger } from '../../../lib/logger';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../../errors/AppError";
import { runSerializable } from "../../../utils/transaction";
import {
  computeScheduleStatus,
  toExamScheduleDto,
} from "../../exam-schedules/mappers/exam-schedule.mapper";
import * as scheduleRepo from "../../exam-schedules/repositories/exam-schedule.repository";
import type { ScheduleWriteInput } from "../../exam-schedules/types/exam-schedule.types";
import * as repo from "../repositories/teacher-exam-schedule.repository";
import { notifyUsers } from "../../notifications/notifications.service";
import type { TeacherExamScheduleBody, TeacherMakeupScheduleBody } from "../validators/teacher-exam-schedule.validator";
import { requireVerifiedExamAnchor } from "./exam-blockchain.service";

async function toWriteInput(
  teacherId: string,
  examId: string,
  title: string,
  courseCode: string,
  data: TeacherExamScheduleBody,
  preservePassword = false,
): Promise<ScheduleWriteInput> {
  const passwordHash = data.password
    ? await bcrypt.hash(data.password, 10)
    : preservePassword && data.password === undefined
      ? undefined
      : null;
  return {
    title: `${courseCode} - ${title}`,
    examId,
    startTime: data.startTime,
    endTime: data.endTime,
    durationMinutes: data.durationMinutes,
    maxAttempts: data.maxAttempts,
    passwordHash,
    enableTabLock: data.enableTabLock,
    maxTabSwitches: null,
    requireFullscreen: data.requireFullscreen,
    enableWebcam: data.enableWebcam,
    enableScreenMonitoring: data.enableScreenMonitoring,
    blockCopyPaste: data.blockCopyPaste,
    blockRightClick: data.blockRightClick,
    locationMode: data.locationMode,
    allowedIpRanges: data.allowedIpRanges,
    distributionMode: data.distributionMode,
    randomQuestionCount: data.randomQuestionCount ?? null,
    resultReleaseMode: data.resultReleaseMode,
    resultReleaseAt: data.resultReleaseAt ?? null,
    reviewPolicy: data.allowStudentReview ? "FULL_AFTER_RELEASE" : "NONE",
    reviewStartAt: null,
    reviewEndAt: null,
    status: "SCHEDULED",
    courses: [
      { courseOfferingId: data.courseOfferingId, teacherIds: [teacherId] },
    ],
  };
}

async function context(
  teacherId: string,
  examId: string,
  courseOfferingId: string,
) {
  const [exam, course] = await Promise.all([
    repo.findOwnedExam(teacherId, examId),
    repo.findOwnedCourse(teacherId, courseOfferingId),
  ]);
  if (!exam) throw new NotFoundError("Exam not found");
  if (exam.type === "FINAL")
    throw new ValidationError(
      "Final exams must be centrally scheduled by an administrator",
    );
  if (exam.status !== "READY" || !exam._count.examQuestions)
    throw new ValidationError("Exam must be ready and contain questions");
  if (!course || course.subjectId !== exam.subjectId || course.semesterId !== exam.semesterId)
    throw new ValidationError(
      "Course offering is unavailable or belongs to another subject or semester",
    );

  if (!exam.contentHash) {
    throw new ConflictError('Đề thi chưa có hash nội dung; vui lòng thử lại sau khi hệ thống ghi nhận đề.');
  }
  // Full verification already compares freshly computed, stored and on-chain hashes.
  await requireVerifiedExamAnchor(examId);

  return { exam, course };
}

async function assertNoConflict(
  tx: Parameters<Parameters<typeof runSerializable>[0]>[0],
  teacherId: string,
  courseId: string,
  input: ScheduleWriteInput,
  excludeId?: string,
) {
  const [courseConflict, proctorConflict] =
    await scheduleRepo.findScheduleConflicts(
      tx,
      [courseId],
      [teacherId],
      input.startTime,
      input.endTime,
      excludeId,
    );
  if (courseConflict)
    throw new ConflictError(
      `Course offering ${courseConflict.courseOffering.code} already has an overlapping exam`,
    );
  if (proctorConflict)
    throw new ConflictError(
      "You already have an overlapping proctor assignment, including the 5-minute turnover period",
    );
}

export async function list(teacherId: string, examId: string) {
  await repo.findAccessibleExam(teacherId, examId).then((exam) => {
    if (!exam) throw new NotFoundError("Exam not found");
  });
  return (await repo.listExamSchedules(teacherId, examId)).map(
    toExamScheduleDto,
  );
}

export async function create(
  teacherId: string,
  userId: string,
  examId: string,
  data: TeacherExamScheduleBody,
) {
  const startedAt = Date.now();
  const { exam, course } = await context(teacherId, examId, data.courseOfferingId);
  const verifiedAt = Date.now();
  const input = await toWriteInput(teacherId, examId, exam.title, course.code, {
    ...data, durationMinutes: exam.defaultDurationMinutes,
  });
  const row = await runSerializable(async (tx) => {
      await assertNoConflict(tx, teacherId, data.courseOfferingId, input);
      return scheduleRepo.createSchedule(tx, input, userId);
    });
  const dto = toExamScheduleDto(row);
  const createdAt = Date.now();
  const targets = await repo.listCourseStudentNotificationTargets(data.courseOfferingId);
  await notifyUsers(
    targets.map(target => target.userId),
    "Ca thi mới",
    `Giảng viên vừa tạo ca thi "${dto.title}" cho lớp ${course.code}.`,
    { link: `/student/course-offerings/${data.courseOfferingId}/exam-schedules/${dto.id}` },
  );
  logger.info('Teacher schedule creation completed', { verificationMs: verifiedAt - startedAt,
    creationMs: createdAt - verifiedAt, notificationMs: Date.now() - createdAt, elapsedMs: Date.now() - startedAt });
  return dto;
}

export async function getMakeupEligibility(
  teacherId: string,
  userId: string,
  examId: string,
  scheduleId: string,
) {
  const schedule = await repo.findMakeupEligibility(teacherId, userId, examId, scheduleId)
  if (!schedule) return { eligible: false, reason: 'not_found' as const }

  const now = new Date()
  const FORTY_EIGHT_HOURS_MS = 48 * 60 * 60 * 1000
  const deadline = new Date(schedule.endTime.getTime() + FORTY_EIGHT_HOURS_MS)

  // Quá 48h → không cho tạo
  if (now > deadline) {
    return { eligible: false, reason: 'deadline_passed' as const, deadline }
  }
  // Đã có ca dự phòng → không cho tạo thêm
  const existingMakeup = schedule.makeupSchedules[0]
  if (existingMakeup) {
    return {
      eligible: false,
      reason: 'makeup_exists' as const,
      deadline,
      existingMakeup: {
        id: existingMakeup.id,
        status: existingMakeup.status,
        startTime: existingMakeup.startTime,
        endTime: existingMakeup.endTime,
      },
    }
  }

  return { eligible: true, reason: null, deadline }
}

export async function createMakeup(
  teacherId: string,
  userId: string,
  examId: string,
  sourceScheduleId: string,
  data: TeacherMakeupScheduleBody,
) {
  const source = await runSerializable(async (tx) => {
    const current = await repo.findOwnedScheduleForMakeup(tx, teacherId, userId, examId, sourceScheduleId)
    if (!current) throw new NotFoundError("Exam schedule not found")
    return current
  })
  const course = source.scheduleCourses[0]?.courseOffering
  if (!course) throw new NotFoundError("Course offering not found")

  // ── Validate nghiệp vụ ca dự phòng ──────────────────────────────────────────

  const now = new Date()
  const FORTY_EIGHT_HOURS_MS = 48 * 60 * 60 * 1000
  const deadline = new Date(source.endTime.getTime() + FORTY_EIGHT_HOURS_MS)

  // Ca gốc chưa kết thúc thì không thể tạo ca dự phòng
  const sourceStatus = computeScheduleStatus(source.status, source.startTime, source.endTime)
  if (sourceStatus !== 'CLOSED') {
    throw new ConflictError('Ca gốc chưa kết thúc, không thể tạo ca dự phòng')
  }

  // Quá 48h kể từ khi ca gốc kết thúc
  if (now > deadline) {
    throw new ConflictError('Đã quá 48 giờ kể từ khi ca thi kết thúc, không thể tạo ca dự phòng')
  }

  // Đã có ca dự phòng
  if (source._count.makeupSchedules > 0) {
    throw new ConflictError('Ca thi này đã có ca dự phòng, không thể tạo thêm')
  }

  // startTime phải sau endTime của ca gốc
  if (data.startTime <= source.endTime) {
    throw new ValidationError('Thời gian bắt đầu ca dự phòng phải sau khi ca gốc kết thúc')
  }

  // ── Xác định examId cho ca dự phòng ─────────────────────────────────────────

  // Nếu GV chọn đề khác thì verify đề đó, không thì dùng đề gốc
  const makeupExamId = data.makeupExamId ?? examId
  let makeupDurationMinutes = source.durationMinutes
  if (makeupExamId !== examId) {
    // Kiểm tra đề mới: phải cùng môn học, đã anchor blockchain
    const makeupExam = await repo.findOwnedExam(teacherId, makeupExamId)
    if (!makeupExam) throw new NotFoundError('Đề thi dự phòng không tồn tại hoặc bạn không có quyền')
    if (makeupExam.subjectId !== source.exam.subjectId) {
      throw new ValidationError('Đề thi dự phòng phải cùng môn học với ca gốc')
    }
    if (makeupExam.status !== 'READY' || !makeupExam._count.examQuestions) {
      throw new ValidationError('Đề thi dự phòng phải ở trạng thái sẵn sàng và có câu hỏi')
    }
    makeupDurationMinutes = makeupExam.defaultDurationMinutes
  }
  await requireVerifiedExamAnchor(makeupExamId)

  // ── Validate sinh viên ────────────────────────────────────────────────────────

  const students = await repo.listCourseStudents(course.id, data.studentIds)
  if (students.length !== new Set(data.studentIds).size) {
    throw new ValidationError("Một số sinh viên không thuộc lớp học phần này")
  }

  // ── Tạo ScheduleWriteInput cho ca dự phòng ────────────────────────────────────

  const passwordHash = data.password ? await bcrypt.hash(data.password, 10) : null
  const input: ScheduleWriteInput = {
    title: `${course.code} - ${source.exam.title} (Dự phòng)`,
    examId: makeupExamId,
    startTime: data.startTime,
    endTime: data.endTime,
    durationMinutes: makeupDurationMinutes,
    maxAttempts: 1,
    passwordHash,
    enableTabLock: data.enableTabLock,
    maxTabSwitches: null,
    requireFullscreen: data.requireFullscreen,
    enableWebcam: data.enableWebcam,
    enableScreenMonitoring: data.enableScreenMonitoring,
    blockCopyPaste: data.blockCopyPaste,
    blockRightClick: data.blockRightClick,
    locationMode: source.locationMode,
    allowedIpRanges: source.allowedIpRanges,
    distributionMode: 'SHUFFLE_QUESTIONS_AND_OPTIONS',
    randomQuestionCount: null,
    resultReleaseMode: 'MANUAL',
    resultReleaseAt: null,
    reviewPolicy: 'NONE',
    reviewStartAt: null,
    reviewEndAt: null,
    status: 'SCHEDULED',
    courses: [{ courseOfferingId: course.id, teacherIds: [teacherId] }],
    makeupOfScheduleId: sourceScheduleId,
    targetStudentIds: data.studentIds,
  }

  const row = await runSerializable(async (tx) => {
    await assertNoConflict(tx, teacherId, course.id, input)
    return scheduleRepo.createSchedule(tx, input, userId)
  })
  const dto = toExamScheduleDto(row)
  await Promise.all(students.map((student) => notifyUsers(
    [student.userId],
    "Ca thi dự phòng",
    `Giảng viên vừa tạo ca thi dự phòng "${dto.title}" cho bạn.`,
    { link: `/student/course-offerings/${course.id}/exam-schedules/${dto.id}` },
  )))
  return dto
}

export async function update(
  teacherId: string,
  userId: string,
  examId: string,
  scheduleId: string,
  data: TeacherExamScheduleBody,
) {
  const { exam, course } = await context(teacherId, examId, data.courseOfferingId);
  const input = await toWriteInput(teacherId, examId, exam.title, course.code, data, true);
  const dto = toExamScheduleDto(
    await runSerializable(async (tx) => {
      const current = await repo.findOwnedSchedule(
        tx,
        teacherId,
        userId,
        scheduleId,
      );
      if (!current) throw new NotFoundError("Exam schedule not found");
      if (current.exam.status === "LOCKED")
        throw new ConflictError(
          "Exam distribution is locked; reopen it before updating a schedule",
        );
      const status = computeScheduleStatus(
        current.status,
        current.startTime,
        current.endTime,
      );
      if (!["DRAFT", "SCHEDULED"].includes(status) || current._count.attempts)
        throw new ConflictError("Exam schedule is locked");
      input.durationMinutes = exam.defaultDurationMinutes;
      await assertNoConflict(
        tx,
        teacherId,
        data.courseOfferingId,
        input,
        scheduleId,
      );
      return scheduleRepo.updateSchedule(tx, scheduleId, input);
    }),
  );
  const targets = await repo.listCourseStudentNotificationTargets(data.courseOfferingId);
  await notifyUsers(
    targets.map((target) => target.userId),
    "Cập nhật ca thi",
    `Giảng viên vừa cập nhật ca thi "${dto.title}" cho lớp ${course.code}.`,
    { link: `/student/course-offerings/${data.courseOfferingId}/exam-schedules/${dto.id}` },
  ).catch(() => undefined);
  return dto;
}

export async function cancel(
  teacherId: string,
  userId: string,
  scheduleId: string,
  reason: string,
) {
  const dto = toExamScheduleDto(
    await runSerializable(async (tx) => {
      const current = await repo.findOwnedSchedule(
        tx,
        teacherId,
        userId,
        scheduleId,
      );
      if (!current) throw new NotFoundError("Exam schedule not found");
      if (current.exam.status === "LOCKED")
        throw new ConflictError(
          "Exam distribution is locked; reopen it before cancelling a schedule",
        );
      const status = computeScheduleStatus(
        current.status,
        current.startTime,
        current.endTime,
      );
      if (!["DRAFT", "SCHEDULED"].includes(status))
        throw new ConflictError("Exam schedule cannot be cancelled");
      return scheduleRepo.cancelSchedule(tx, scheduleId, reason);
    }),
  );
  const reasonSuffix = reason.trim() ? ` Lý do: ${reason.trim()}.` : "";
  await Promise.all(
    dto.courses.map(async (course) => {
      const targets = await repo.listCourseStudentNotificationTargets(course.id);
      await notifyUsers(
        targets.map((target) => target.userId),
        "Hủy ca thi",
        `Ca thi "${dto.title}" của lớp ${course.code} đã bị hủy.${reasonSuffix}`,
        { link: `/student/course-offerings/${course.id}` },
      ).catch(() => undefined);
    }),
  );
  return dto;
}
