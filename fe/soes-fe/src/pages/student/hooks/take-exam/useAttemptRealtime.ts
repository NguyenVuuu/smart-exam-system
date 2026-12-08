import { useEffect } from 'react'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { getSocket } from '../../../../api/socket'
import { refreshAccessToken } from '../../../../api/axios'
import { takeExamQueryKeys } from './useTakeExamApi'
import type { TakeExamSession } from '../../types/take-exam.types'

export function updateCachedAttemptDeadline(client: QueryClient, key: readonly unknown[], deadline: string | undefined) {
  if (!deadline || !Number.isFinite(Date.parse(deadline))) return
  client.setQueryData<TakeExamSession>(key, current => {
    if (!current || Date.parse(deadline) <= Date.parse(current.deadlineAt)) return current
    return { ...current, deadlineAt: deadline, remainingSeconds: Math.max(0, Math.floor((Date.parse(deadline) - Date.now()) / 1000)) }
  })
}

export function useAttemptRealtime(input: {
  enabled: boolean; scheduleId: string; attemptId: string; faceVerificationId?: string
}) {
  const client = useQueryClient()
  const { enabled, scheduleId, attemptId, faceVerificationId } = input
  useEffect(() => {
    if (!enabled || !scheduleId || !attemptId) return
    const socket = getSocket()
    let cancelled = false
    let retry: ReturnType<typeof setTimeout> | undefined
    const updateDeadline = (deadline: string | undefined) => {
      updateCachedAttemptDeadline(client, takeExamQueryKeys.attempt(scheduleId, attemptId, faceVerificationId), deadline)
    }
    const join = () => {
      clearTimeout(retry)
      if (cancelled || !socket.connected) return
      socket.timeout(8_000).emit('proctoring:join_attempt', { scheduleId, attemptId },
        (error: Error | null, response: { ok: boolean; deadlineAt?: string } | undefined) => {
          if (cancelled) return
          if (error || !response?.ok) retry = setTimeout(join, 5_000)
          else updateDeadline(response.deadlineAt)
        })
    }
    const recoverAuth = (error: Error) => {
      if (error.message === 'jwt expired') void refreshAccessToken().catch(() => undefined)
    }
    const timeExtended = (event: { scheduleId: string; attemptId: string; newDeadline: string; extraMinutes: number }) => {
      if (event.scheduleId !== scheduleId || event.attemptId !== attemptId) return
      updateDeadline(event.newDeadline)
      toast.success(`Giảng viên đã gia hạn thêm ${event.extraMinutes} phút.`)
    }
    socket.on('connect', join)
    socket.on('connect_error', recoverAuth)
    socket.on('proctoring:time-extended', timeExtended)
    if (socket.connected) join()
    return () => {
      cancelled = true
      clearTimeout(retry)
      socket.off('connect', join)
      socket.off('connect_error', recoverAuth)
      socket.off('proctoring:time-extended', timeExtended)
    }
  }, [enabled, scheduleId, attemptId, faceVerificationId, client])
}
