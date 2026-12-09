import { test } from 'node:test'
import assert from 'node:assert/strict'
import Module from 'node:module'

test('monitoring socket subscription requires an active backoffice account and MONITORING_VIEW', async context => {
  const prismaId = require.resolve('../../lib/prisma')
  const serviceId = require.resolve('./admin-monitoring-access')
  const original = require.cache[prismaId]
  let active = true
  let allowed = true
  const stub = new Module(prismaId)
  stub.exports = { __esModule: true, default: {
    admin: { findUnique: async () => ({ userId: 'user', role: 'ADMIN', status: active ? 'ACTIVE' : 'INACTIVE', permissionOverrides: [] }) },
    backofficeRolePermission: { findMany: async () => allowed ? [{ permission: 'MONITORING_VIEW' }] : [] },
  } }
  require.cache[prismaId] = stub
  delete require.cache[serviceId]
  context.after(() => { if (original) require.cache[prismaId] = original; else delete require.cache[prismaId]; delete require.cache[serviceId] })
  const { requireMonitoringSocketAccess } = await import('./admin-monitoring-access')
  const user = { id: 'user', profileId: 'admin', role: 'ADMIN' }
  await requireMonitoringSocketAccess(user)
  await assert.rejects(requireMonitoringSocketAccess({ ...user, role: 'STUDENT' }), { statusCode: 403 })
  await assert.rejects(requireMonitoringSocketAccess({ ...user, id: 'other' }), { statusCode: 403 })
  active = false
  await assert.rejects(requireMonitoringSocketAccess(user), { statusCode: 403 })
  active = true
  allowed = false
  await assert.rejects(requireMonitoringSocketAccess(user), { statusCode: 403 })
})
