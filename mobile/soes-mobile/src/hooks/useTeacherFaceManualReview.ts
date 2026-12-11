import { useCallback, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { approveFaceManualEntry, getPendingFaceManualReviews } from '../api/teacher-face-review.api'
import type { PendingFaceManualReview } from '../types/teacher-face-review.types'

function errorStatus(error: unknown): number | undefined {
  return (error as { response?: { status?: number } } | null)?.response?.status
}

export function useTeacherFaceManualReview(scheduleId: string) {
  const [requests, setRequests] = useState<PendingFaceManualReview[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [submittingId, setSubmittingId] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const active = useRef(false)
  const generation = useRef(0)
  const submitting = useRef(false)

  const refresh = useCallback(async () => {
    if (!active.current || submitting.current) return
    const current = ++generation.current
    try {
      const items = await getPendingFaceManualReviews(scheduleId)
      if (!active.current || current !== generation.current) return
      setRequests(items)
      setSelectedId(id => items.some(item => item.studentId === id) ? id : null)
      setError(null)
    } catch (reason) {
      if (!active.current || current !== generation.current) return
      if (errorStatus(reason) === 403) {
        setRequests([])
        setSelectedId(null)
        setError('Bạn không có quyền xem yêu cầu. Vui lòng kiểm tra phân công coi thi.')
      } else setError('Không thể tải danh sách chờ xác minh. Vui lòng thử lại.')
    } finally {
      if (active.current && current === generation.current) setLoading(false)
    }
  }, [scheduleId])

  useFocusEffect(useCallback(() => {
    active.current = true
    void refresh()
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void refresh()
    }, 10_000)
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') void refresh()
    })
    return () => {
      active.current = false
      generation.current++
      setSelectedId(null)
      clearInterval(timer)
      listener.remove()
    }
  }, [refresh]))

  const approve = async (studentId: string, reason: string) => {
    if (!active.current || submitting.current) return null
    const trimmed = reason.trim()
    if (trimmed.length < 10 || trimmed.length > 500) {
      setActionError('Vui lòng nhập lý do xác nhận từ 10 đến 500 ký tự.')
      return null
    }
    if (!requests.some(item => item.studentId === studentId)) {
      setActionError('Yêu cầu không còn trong danh sách chờ. Vui lòng làm mới.')
      return null
    }
    submitting.current = true
    generation.current++ // Older list responses cannot restore an approved request.
    setSubmittingId(studentId)
    setActionError(null)
    let revalidate = false
    try {
      const grant = await approveFaceManualEntry(scheduleId, studentId, trimmed)
      if (!active.current) return null
      setRequests(items => items.filter(item => item.studentId !== studentId))
      setSelectedId(null)
      setLoading(false)
      return grant
    } catch (reason) {
      if (!active.current) return null
      const status = errorStatus(reason)
      revalidate = status === 403 || status === 409
      setActionError(status === 403
        ? 'Bạn không được phép xác nhận yêu cầu này. Vui lòng kiểm tra phân công coi thi.'
        : status === 409
          ? 'Yêu cầu đã thay đổi, đã được duyệt hoặc ca thi không còn mở. Vui lòng kiểm tra lại danh sách.'
          : 'Chưa nhận được xác nhận từ máy chủ. Hãy làm mới danh sách trước khi thử lại.')
      return null
    } finally {
      submitting.current = false
      setSubmittingId(null)
      if (revalidate && active.current) void refresh()
    }
  }

  const select = (studentId: string) => {
    if (submitting.current || !requests.some(item => item.studentId === studentId)) return
    setActionError(null)
    setSelectedId(studentId)
  }
  const close = () => {
    if (submitting.current) return
    setSelectedId(null)
    setActionError(null)
  }

  return { requests, loading, error, actionError, submittingId, selectedId, select, close, refresh, approve }
}
