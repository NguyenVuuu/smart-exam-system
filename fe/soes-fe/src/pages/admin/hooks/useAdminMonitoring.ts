import { useAccountQuery } from '../../../hooks/useAccountQuery'
import { useEffect } from 'react'
import { toast } from 'sonner'
import { getSocket } from '../../../api/socket'
import type { AdminProctoringRowDto } from '../api/admin-monitoring.api'
import { getAdminProctoringOverview, getAdminReportsOverview } from '../api/admin-monitoring.api'

export function useAdminProctoringOverview() {
  const query = useAccountQuery(['admin-proctoring'], getAdminProctoringOverview)
  const { setData, reload } = query
  useEffect(() => {
    const socket = getSocket()
    const seen = new Set<string>()
    const join = () => socket.emit('monitoring:join', (response: { ok: boolean }) => {
      if (response.ok) void reload()
    })
    type IpWarning = AdminProctoringRowDto['recentViolations'][number] & { scheduleId: string }
    const onWarning = (warning: IpWarning) => {
      if (!warning.id || seen.has(warning.id) || !['IP_CHANGED', 'SHARED_IP'].includes(warning.type)) return
      seen.add(warning.id)
      if (seen.size > 1000) seen.delete(seen.values().next().value!)
      setData(current => current?.map(row => row.id !== warning.scheduleId || row.recentViolations.some(item => item.id === warning.id)
        ? row : { ...row, warnings: row.warnings + 1,
          recentViolations: [{ ...warning, evidenceCount: 0, evidenceUrls: [] }, ...row.recentViolations].slice(0, 8) }))
      toast.warning(`Cảnh báo IP: ${warning.studentName}`, { description: warning.description ?? warning.type })
    }
    if (socket.connected) join()
    socket.on('connect', join)
    socket.on('proctoring:ip-warning', onWarning)
    return () => {
      socket.off('connect', join)
      socket.off('proctoring:ip-warning', onWarning)
      socket.emit('monitoring:leave')
    }
  }, [setData, reload])
  return { rows: query.data ?? [], loading: query.isFetching,
    error: query.isError ? 'Không thể tải dữ liệu giám sát ca thi.' : null, retry: query.reload }
}

export function useAdminReportsOverview() {
  const query = useAccountQuery(['admin-reports'], getAdminReportsOverview)
  return { data: query.data ?? null, loading: query.isFetching,
    error: query.isError ? 'Không thể tải dữ liệu báo cáo.' : null, retry: query.reload }
}
