import prisma from '../../../lib/prisma'
import type { PostBody } from '../validators/teacher-course-post.validator'

export interface PostAttachmentInput {
  fileName: string; objectName: string; fileSize: number; contentType: string; storagePath: string
}

export const postInclude = {
  createdBy: { include: { user: { select: { fullName: true } } } },
  attachments: true,
}

export const findOwnedCourse = (teacherId: string, courseId: string) => prisma.courseOffering.findFirst({
  where: { id: courseId, teacherId }, select: { id: true, code: true },
})
export const findOwnedPost = (teacherId: string, courseId: string, postId: string) => prisma.post.findFirst({
  where: { id: postId, courseOfferingId: courseId, createdById: teacherId },
  include: { ...postInclude, courseOffering: { select: { code: true } } },
})
export const createPost = (teacherId: string, courseId: string, data: PostBody, attachments: PostAttachmentInput[]) => prisma.post.create({
  data: {
    title: data.title, content: data.content, status: data.status, courseOfferingId: courseId, createdById: teacherId,
    publishedAt: data.status === 'PUBLISHED' ? new Date() : null,
    attachments: { create: attachments },
  }, include: postInclude,
})
export const updatePost = (id: string, data: PostBody, attachments: PostAttachmentInput[] = []) => prisma.post.update({
  where: { id },
  data: {
    title: data.title, content: data.content, status: data.status,
    publishedAt: data.status === 'PUBLISHED' ? new Date() : null,
    attachments: { create: attachments,
      ...(data.removedAttachmentIds?.length && { deleteMany: { id: { in: data.removedAttachmentIds } } }) },
  },
  include: postInclude,
})
export const setPostPinned = (id: string, isPinned: boolean) => prisma.post.update({
  where: { id }, data: { isPinned }, include: postInclude,
})
export const setPostStatus = (id: string, status: 'DRAFT' | 'PUBLISHED') => prisma.post.update({
  where: { id },
  data: { status, publishedAt: status === 'PUBLISHED' ? new Date() : null },
  include: postInclude,
})
export const findAttachment = (teacherId: string, courseId: string, postId: string, attachmentId: string) =>
  prisma.postAttachment.findFirst({
    where: { id: attachmentId, postId, post: { courseOfferingId: courseId, courseOffering: { teacherId } } },
  })
export const deletePost = (id: string) => prisma.$transaction(async (tx) => {
  const attachments = await tx.postAttachment.findMany({ where: { postId: id }, select: { storagePath: true } })
  await tx.postAttachment.deleteMany({ where: { postId: id } })
  await tx.post.delete({ where: { id } })
  return attachments
})
