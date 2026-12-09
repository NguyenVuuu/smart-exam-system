import prisma from '../../lib/prisma'
import { ForbiddenError } from '../../errors/AppError'
import { resolveBackofficePermissions } from '../auth/permissions/backoffice-permissions'

export async function requireMonitoringSocketAccess(user: { id: string; profileId: string; role: string }) {
  if (user.role !== 'ADMIN' && user.role !== 'EDUCATION_OFFICER') throw new ForbiddenError()
  const account = await prisma.admin.findUnique({ where: { id: user.profileId }, select: {
    userId: true, role: true, status: true, permissionOverrides: { select: { permission: true, allowed: true } },
  } })
  if (!account || account.userId !== user.id || account.role !== user.role || account.status !== 'ACTIVE') throw new ForbiddenError()
  const grants = await prisma.backofficeRolePermission.findMany({ where: { role: account.role }, select: { permission: true } })
  if (!resolveBackofficePermissions(grants, account.permissionOverrides).includes('MONITORING_VIEW')) throw new ForbiddenError()
}
