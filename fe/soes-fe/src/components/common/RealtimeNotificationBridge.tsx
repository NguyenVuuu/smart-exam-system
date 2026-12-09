import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { getSocket } from '../../api/socket'
import { useAuthStore } from '../../store/authStore'

interface RealtimeNotificationPayload {
  id?: string
  title?: string
  content?: string
}

interface RealtimeAppealPayload {
  student?: { fullName?: string; studentCode?: string }
  exam?: { title?: string }
}

export default function RealtimeNotificationBridge() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  const role = useAuthStore((state) => state.user?.role)
  const queryClient = useQueryClient()
  const seenIdsRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    if (!isAuthenticated) return

    const socket = getSocket()

    const handleNotificationCreated = (payload: RealtimeNotificationPayload) => {
      if (payload.id) {
        if (seenIdsRef.current.has(payload.id)) return
        seenIdsRef.current.add(payload.id)
        if (seenIdsRef.current.size > 200) {
          const oldest = seenIdsRef.current.values().next().value
          if (oldest) seenIdsRef.current.delete(oldest)
        }
      }

      if (payload.title) {
        toast.info(payload.title, {
          description: payload.content || undefined,
          duration: 5000,
        })
      }

      if (role === 'STUDENT') {
        window.dispatchEvent(new CustomEvent('student-notifications:changed'))
        void queryClient.invalidateQueries({ queryKey: ['student-dashboard'] })
      }
    }

    const handleAppealCreated = (payload: RealtimeAppealPayload) => {
      if (role !== 'TEACHER') return
      const studentName = payload.student?.fullName || 'Sinh viên'
      const examTitle = payload.exam?.title ? ` · ${payload.exam.title}` : ''
      toast.info('Yêu cầu phúc khảo mới', {
        description: `${studentName} vừa gửi yêu cầu phúc khảo${examTitle}.`,
        duration: 5500,
      })
    }

    const handleAppealUpdated = () => {
      if (role !== 'STUDENT') return
      toast.success('Cập nhật phúc khảo', {
        description: 'Giảng viên vừa cập nhật kết quả xử lý phúc khảo của bạn.',
        duration: 5000,
      })
    }

    const handleScoreFinalized = () => {
      if (role !== 'STUDENT') return
      toast.success('Điểm bài thi đã được công bố', {
        description: 'Bạn có thể vào mục Điểm số hoặc Chi tiết bài thi để xem kết quả.',
        duration: 5000,
      })
      void queryClient.invalidateQueries({ queryKey: ['student-dashboard'] })
    }

    socket.on('notification:created', handleNotificationCreated)
    socket.on('grade_appeal:created', handleAppealCreated)
    socket.on('grade_appeal:updated', handleAppealUpdated)
    socket.on('exam_score:finalized', handleScoreFinalized)

    return () => {
      socket.off('notification:created', handleNotificationCreated)
      socket.off('grade_appeal:created', handleAppealCreated)
      socket.off('grade_appeal:updated', handleAppealUpdated)
      socket.off('exam_score:finalized', handleScoreFinalized)
    }
  }, [isAuthenticated, queryClient, role])

  return null
}
