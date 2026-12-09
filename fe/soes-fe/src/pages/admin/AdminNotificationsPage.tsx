import { Bell, CheckCheck, ChevronLeft, ChevronRight, Inbox, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import type { TeacherNotification } from '../teacher/api/teacher-notifications.api'
import { formatTeacherNotificationTime } from '../teacher/utils/teacher-notification.utils'
import AdminButton from './components/AdminButton'
import AdminLayout from './components/AdminLayout'
import AdminPageHeader from './components/AdminPageHeader'
import { useAdminNotifications } from './hooks/useAdminNotifications'

const PAGE_SIZE = 10

export default function AdminNotificationsPage() {
  const user = useAuthStore((state) => state.user)
  const navigate = useNavigate()
  const { items, unreadCount, loading, error, load, markRead, markAllRead } =
    useAdminNotifications(user?.id)
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [page, setPage] = useState(1)

  const filteredItems = unreadOnly ? items.filter((item) => !item.isRead) : items
  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const visibleItems = filteredItems.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  const openNotification = (notification: TeacherNotification) => {
    void markRead(notification.id)
    if (notification.link?.startsWith('/admin/')) {
      navigate(notification.link)
    }
  }

  return (
    <AdminLayout>
      <AdminPageHeader
        icon={<Bell size={20} />}
        title="Thông báo"
        description="Theo dõi thông báo phê duyệt đề thi, lịch thi tập trung và các cập nhật hệ thống."
        action={
          <div className="flex flex-wrap gap-2">
            <AdminButton
              tone="secondary"
              icon={<CheckCheck size={15} />}
              disabled={loading || unreadCount === 0}
              onClick={() => void markAllRead()}
            >
              Đánh dấu tất cả đã đọc
            </AdminButton>
            <AdminButton
              tone="secondary"
              icon={<RefreshCw size={15} className={loading ? 'animate-spin' : ''} />}
              disabled={loading}
              onClick={() => void load()}
            >
              Làm mới
            </AdminButton>
          </div>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-xs">
          <p className="text-xs font-semibold uppercase text-slate-500">Tổng thông báo</p>
          <p className="mt-1 text-2xl font-bold text-emerald-600">{items.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-xs">
          <p className="text-xs font-semibold uppercase text-slate-500">Chưa đọc</p>
          <p className="mt-1 text-2xl font-bold text-amber-600">{unreadCount}</p>
        </div>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-bold text-slate-900">Danh sách thông báo</h2>
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setUnreadOnly(false)
                setPage(1)
              }}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                !unreadOnly ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tất cả ({items.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setUnreadOnly(true)
                setPage(1)
              }}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                unreadOnly ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Chưa đọc ({unreadCount})
            </button>
          </div>
        </div>

        {loading && (
          <div className="space-y-2 p-5">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="h-20 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        )}

        {!loading && error && (
          <div className="px-5 py-14 text-center">
            <p className="text-sm text-rose-600">{error}</p>
            <button
              type="button"
              onClick={() => void load()}
              className="mt-3 cursor-pointer rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
            >
              Thử lại
            </button>
          </div>
        )}

        {!loading && !error && filteredItems.length === 0 && (
          <div className="flex flex-col items-center px-5 py-14 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-slate-100 text-slate-400">
              <Inbox size={22} />
            </span>
            <p className="mt-3 text-sm font-semibold text-slate-700">
              {unreadOnly ? 'Không có thông báo chưa đọc' : 'Chưa có thông báo'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {unreadOnly ? 'Bạn đã đọc toàn bộ thông báo hiện có.' : 'Thông báo mới sẽ xuất hiện tại đây.'}
            </p>
          </div>
        )}

        {!loading && !error && filteredItems.length > 0 && (
          <>
            <div className="divide-y divide-slate-100">
              {visibleItems.map((notification) => (
                <button
                  key={notification.id}
                  type="button"
                  onClick={() => openNotification(notification)}
                  className={`group grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-start gap-3 px-5 py-4 text-left transition-colors hover:bg-slate-50 ${
                    notification.isRead ? 'bg-white' : 'border-l-2 border-l-emerald-600 bg-emerald-50/35 pl-[18px]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      {!notification.isRead && <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-600" />}
                      <p className="text-sm font-semibold text-slate-950">{notification.title}</p>
                      {!notification.isRead && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700">
                          Mới
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">{notification.content}</p>
                    <p className="mt-1.5 text-xs text-slate-400">
                      {formatTeacherNotificationTime(notification.createdAt)}
                    </p>
                  </div>
                  <span className="mt-2 grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition-colors group-hover:bg-white group-hover:text-emerald-600">
                    <ChevronRight size={17} />
                  </span>
                </button>
              ))}
            </div>

            {filteredItems.length > PAGE_SIZE && (
              <div className="flex flex-col gap-3 border-t border-slate-100 bg-white px-5 py-3.5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:text-sm">
                <span>
                  Hiển thị <strong className="text-slate-800">{(currentPage - 1) * PAGE_SIZE + 1}</strong>–
                  <strong className="text-slate-800">{Math.min(currentPage * PAGE_SIZE, filteredItems.length)}</strong>{' '}
                  trên <strong className="text-slate-800">{filteredItems.length}</strong> thông báo
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Trang trước"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage <= 1}
                    className="cursor-pointer rounded-xl border border-slate-200 p-2 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <span className="min-w-14 text-center font-semibold text-slate-700">
                    {currentPage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    aria-label="Trang sau"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage >= totalPages}
                    className="cursor-pointer rounded-xl border border-slate-200 p-2 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </AdminLayout>
  )
}
