import { NotFoundError } from '../../../errors/AppError'
import { storageBuckets } from '../../../config/storage'
import { downloadBufferFromBucket, removeObjectsFromBucket, uploadBufferToBucket } from '../../../services/storage.service'
import { notifyCourseStudents } from '../../notifications/notifications.service'
import { toPostDto } from '../mappers/teacher-course.mapper'
import * as repo from '../repositories/teacher-course-post.repository'
import type { PostBody } from '../validators/teacher-course-post.validator'

const attachmentData = async (courseCode: string, files: Express.Multer.File[]) => {
  const prefix = `course-offerings/${encodeURIComponent(courseCode)}/post-attachments`
  const uploaded = await Promise.all(files.map((file) => uploadBufferToBucket(storageBuckets.courseMaterials, file, prefix)))

  return uploaded.map((file) => ({
    fileName: file.originalName,
    objectName: file.objectName,
    fileSize: file.fileSize,
    contentType: file.contentType,
    storagePath: file.storagePath,
  }))
}

const requireCourse = async (teacherId: string, courseId: string) => {
  const course = await repo.findOwnedCourse(teacherId, courseId)
  if (!course) throw new NotFoundError('Course offering not found')
  return course
}

const requirePost = async (teacherId: string, courseId: string, postId: string) => {
  const post = await repo.findOwnedPost(teacherId, courseId, postId)
  if (!post) throw new NotFoundError('Post not found')
  return post
}

export async function create(teacherId: string, courseId: string, data: PostBody, files: Express.Multer.File[]) {
  const course = await requireCourse(teacherId, courseId)
  const post = toPostDto(await repo.createPost(teacherId, courseId, data, await attachmentData(course.code, files)))
  if (post.status === 'PUBLISHED') {
    await notifyCourseStudents(
      courseId,
      `Bài đăng mới · ${course.code}`,
      post.title,
      { link: `/student/course-offerings/${courseId}/posts/${post.id}` },
    )
  }
  return post
}

export async function update(teacherId: string, courseId: string, postId: string, data: PostBody, files: Express.Multer.File[]) {
  const post = await requirePost(teacherId, courseId, postId)
  const ids = new Set(data.removedAttachmentIds ?? [])
  const removed = post.attachments.filter(file => ids.has(file.id))
  if (removed.length !== ids.size) throw new NotFoundError('Attachment not found in this post')
  const uploaded = await attachmentData(post.courseOffering.code, files)
  await removeObjectsFromBucket(storageBuckets.courseMaterials, removed.map(({ storagePath }) => storagePath))
  return toPostDto(await repo.updatePost(postId, data, uploaded))
}

export async function setPinned(teacherId: string, courseId: string, postId: string, isPinned: boolean) {
  await requirePost(teacherId, courseId, postId)
  return toPostDto(await repo.setPostPinned(postId, isPinned))
}

export async function setStatus(teacherId: string, courseId: string, postId: string, status: 'DRAFT' | 'PUBLISHED') {
  const existing = await requirePost(teacherId, courseId, postId)
  const updated = toPostDto(await repo.setPostStatus(postId, status))
  if (existing.status !== 'PUBLISHED' && status === 'PUBLISHED') {
    await notifyCourseStudents(
      courseId,
      `Bài đăng mới · ${existing.courseOffering.code}`,
      updated.title,
      { link: `/student/course-offerings/${courseId}/posts/${updated.id}` },
    )
  }
  return updated
}

export async function remove(teacherId: string, courseId: string, postId: string) {
  const post = await requirePost(teacherId, courseId, postId)
  await removeObjectsFromBucket(storageBuckets.courseMaterials, post.attachments.map(({ storagePath }) => storagePath))
  await repo.deletePost(postId)
  return { removed: true }
}

export async function download(teacherId: string, courseId: string, postId: string, attachmentId: string) {
  const attachment = await repo.findAttachment(teacherId, courseId, postId, attachmentId)
  if (!attachment) throw new NotFoundError('Attachment not found')

  return {
    ...attachment,
    buffer: await downloadBufferFromBucket(storageBuckets.courseMaterials, attachment.storagePath),
  }
}
