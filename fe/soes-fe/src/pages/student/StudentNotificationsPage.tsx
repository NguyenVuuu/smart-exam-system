import { Bell, CheckCheck, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getSocket } from '../../api/socket'
import {
  getStudentNotifications,
  markAllStudentNotificationsRead,
  markStudentNotificationRead,
  type StudentNotification,
} from './api/student-portal.api'
import StudentLayout from './components/StudentLayout'

const PAGE_SIZE = 10

export default function StudentNotificationsPage() {
  const navigate = useNavigate()
  const [notifications, setNotifications] = useState<StudentNotification[]>([])
  const [page, setPage] = useState(1)
  const [totalItems, setTotalItems] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [unreadCount, setUnreadCount] = useState(0)
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (targetPage = page, onlyUnread = unreadOnly) => {
    setIsLoading(true)
    setError(null)
    try {
      const [pageData, unreadData] = await Promise.all([
        getStudentNotifications({ page: targetPage, pageSize: PAGE_SIZE, unreadOnly: onlyUnread }),
        getStudentNotifications({ page: 1, pageSize: 1, unreadOnly: true }),
      ])
      setNotifications(pageData.items)
      setTotalItems(pageData.pagination.totalItems)
      setTotalPages(Math.max(1, pageData.pagination.totalPages))
      setUnreadCount(unreadData.pagination.totalItems)
    } catch {
      setError('Không thể tải thông báo.')
    } finally {
      setIsLoading(false)
    }
  }, [page, unreadOnly])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load(page, unreadOnly)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load, page, unreadOnly])

  useEffect(() => {
    const socket = getSocket()
    const handleNotificationCreated = (notification: StudentNotification) => {
      setUnreadCount((count) => count + 1)
      setTotalItems((count) => count + 1)
      if (page === 1) {
        setNotifications((current) =>
          current.some((item) => item.id === notification.id)
            ? current
            : [notification, ...current].slice(0, PAGE_SIZE),
        )
      }
    }

    socket.on('notification:created', handleNotificationCreated)
    return () => {
      socket.off('notification:created', handleNotificationCreated)
    }
  }, [page])

  const markRead = async (item: StudentNotification) => {
    if (item.isRead) return
    setNotifications((current) =>
      current.map((entry) => (entry.id === item.id ? { ...entry, isRead: true } : entry)),
    )
    setUnreadCount((count) => Math.max(0, count - 1))
    try {
      await markStudentNotificationRead(item.id)
      window.dispatchEvent(new Event('student-notifications:changed'))
    } catch {
      setNotifications((current) =>
        current.map((entry) => (entry.id === item.id ? { ...entry, isRead: false } : entry)),
      )
      setUnreadCount((count) => count + 1)
    }
  }

  const handleNotificationClick = async (item: StudentNotification) => {
    const target = resolveNotificationLink(item)
    await markRead(item)
    if (target) navigate(target)
  }

  const markAllRead = async () => {
    const previous = notifications
    const previousUnread = unreadCount
    setNotifications((current) => current.map((item) => ({ ...item, isRead: true })))
    setUnreadCount(0)
    try {
      await markAllStudentNotificationsRead()
      window.dispatchEvent(new Event('student-notifications:changed'))
    } catch {
      setNotifications(previous)
      setUnreadCount(previousUnread)
    }
  }

  return (
    <StudentLayout mainClassName="space-y-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Bell size={22} />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">Thông báo</h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Các cập nhật quan trọng từ lớp học phần và hệ thống thi.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={markAllRead}
            disabled={isLoading || unreadCount === 0}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CheckCheck size={15} /> Đánh dấu tất cả đã đọc
          </button>
          <button
            type="button"
            onClick={() => void load(page, unreadOnly)}
            disabled={isLoading}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw size={15} className={isLoading ? 'animate-spin' : ''} /> Làm mới
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Metric label="Tổng thông báo" value={totalItems} tone="text-blue-600" />
        <Metric label="Chưa đọc" value={unreadCount} tone="text-emerald-600" />
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900">Danh sách thông báo</h2>
            {isLoading && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400">
                <RefreshCw size={13} className="animate-spin" /> Đang tải
              </span>
            )}
          </div>
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setUnreadOnly(false)
                setPage(1)
              }}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                !unreadOnly ? 'bg-white text-blue-600 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tất cả
            </button>
            <button
              type="button"
              onClick={() => {
                setUnreadOnly(true)
                setPage(1)
              }}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                unreadOnly ? 'bg-white text-blue-600 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Chưa đọc ({unreadCount})
            </button>
          </div>
        </div>

        {isLoading && <Message text="Đang tải thông báo..." />}
        {!isLoading && error && <Message text={error} />}
        {!isLoading && !error && notifications.length === 0 && (
          <Message text={unreadOnly ? 'Không có thông báo chưa đọc.' : 'Bạn chưa có thông báo nào.'} />
        )}
        {!isLoading && !error && notifications.length > 0 && (
          <div className="divide-y divide-slate-100">
            {notifications.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => void handleNotificationClick(item)}
                className={`group grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-start gap-3 px-5 py-4 text-left transition-colors hover:bg-slate-50 ${
                  item.isRead ? 'bg-white' : 'border-l-2 border-l-blue-600 bg-blue-50/35 pl-[18px]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    {!item.isRead && <span className="h-2 w-2 shrink-0 rounded-full bg-blue-600" />}
                    <p className="text-sm font-semibold text-slate-950">{item.title}</p>
                    {!item.isRead && (
                      <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold uppercase text-blue-700">
                        Mới
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">{item.content}</p>
                  <p className="mt-1.5 text-xs text-slate-400">{formatDateTime(item.createdAt)}</p>
                </div>
                <span className="mt-2 grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition-colors group-hover:bg-white group-hover:text-blue-600">
                  <ChevronRight size={17} />
                </span>
              </button>
            ))}
          </div>
        )}

        {!isLoading && !error && totalItems > PAGE_SIZE && (
          <div className="flex flex-col gap-3 border-t border-slate-100 bg-white px-5 py-3.5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:text-sm">
            <span>
              Hiển thị <strong className="text-slate-800">{(page - 1) * PAGE_SIZE + 1}</strong>–
              <strong className="text-slate-800">{Math.min(page * PAGE_SIZE, totalItems)}</strong> trên{' '}
              <strong className="text-slate-800">{totalItems}</strong> thông báo
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Trang trước"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1}
                className="cursor-pointer rounded-xl border border-slate-200 p-2 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="min-w-14 text-center font-semibold text-slate-700">
                {page} / {totalPages}
              </span>
              <button
                type="button"
                aria-label="Trang sau"
                onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                disabled={page >= totalPages}
                className="cursor-pointer rounded-xl border border-slate-200 p-2 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </section>
    </StudentLayout>
  )
}

function Metric({ label, value, tone }: { label: string; value: string | number; tone: string }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-xs">
      <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${tone}`}>{value}</p>
    </div>
  )
}

function Message({ text }: { text: string }) {
  return (
    <div className="flex min-h-56 flex-col items-center justify-center gap-3 px-6 py-10 text-center text-sm text-slate-500">
      <Bell size={34} className="text-slate-300" />
      <span>{text}</span>
    </div>
  )
}

function formatDateTime(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function resolveNotificationLink(item: StudentNotification) {
  if (item.link) return item.link
  const text = `${item.title} ${item.content}`.toLocaleLowerCase('vi')
  if (text.includes('điểm')) return '/student/scores'
  if (text.includes('ca thi') || text.includes('bài thi')) return '/student/exams'
  return null
}
