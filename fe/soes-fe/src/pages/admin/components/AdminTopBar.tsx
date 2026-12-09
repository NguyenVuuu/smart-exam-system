import { Bell, ChevronDown, HelpCircle, KeyRound, Loader2, LogOut, PanelLeftClose, PanelLeftOpen, RefreshCw, UserRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import RoleHelpModal from '../../../components/common/RoleHelpModal'
import { useLogout } from '../../../auth/hooks/useLogout'
import { useSwitchRole } from '../../../auth/hooks/useSwitchRole'
import { useAuthStore } from '../../../store/authStore'
import TeacherNotificationsMenu from '../../teacher/components/TeacherNotificationsMenu'
import type { TeacherNotification } from '../../teacher/api/teacher-notifications.api'
import { useAdminNotifications } from '../hooks/useAdminNotifications'
import { persistentAdminIsCollapsed } from './AdminSidebar'

export default function AdminTopBar() {
  const user = useAuthStore((s) => s.user)
  const navigate = useNavigate()
  const { items: notifications, unreadCount, loading, error, load, markRead, markAllRead } = useAdminNotifications(user?.id)
  const notificationsRef = useRef<HTMLDivElement>(null)
  const { logout } = useLogout()
  const { switchRole, isLoading: isSwitching } = useSwitchRole()
  const hasMultipleRoles = (user?.availableRoles?.length ?? 0) >= 2
  const [openUserMenu, setOpenUserMenu] = useState(false)
  const [openNotifications, setOpenNotifications] = useState(false)
  const [openHelp, setOpenHelp] = useState(false)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => persistentAdminIsCollapsed)

  useEffect(() => {
    const handleToggle = () => {
      setIsSidebarCollapsed((prev) => !prev)
    }
    window.addEventListener('toggle-sidebar', handleToggle)
    return () => window.removeEventListener('toggle-sidebar', handleToggle)
  }, [])

  useEffect(() => {
    if (!openNotifications) return
    const closeOnOutside = (event: MouseEvent) => {
      if (event.target instanceof Node && !notificationsRef.current?.contains(event.target)) setOpenNotifications(false)
    }
    document.addEventListener('mousedown', closeOnOutside)
    return () => document.removeEventListener('mousedown', closeOnOutside)
  }, [openNotifications])

  const selectNotification = (notification: TeacherNotification) => {
    void markRead(notification.id)
    setOpenNotifications(false)
    if (notification.link?.startsWith('/admin/')) navigate(notification.link)
  }

  return (
    <header
      style={{ backgroundColor: 'rgb(30, 41, 59)' }}
      className="h-16 border-b border-slate-700/60 px-6 flex items-center justify-between shrink-0 font-sans text-white z-10 select-none"
    >
      {/* Left side: Sidebar Toggle button & label */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => window.dispatchEvent(new CustomEvent('toggle-sidebar'))}
          className="p-2 text-slate-300 hover:text-[#10b981] hover:bg-slate-700/60 rounded-xl transition-colors flex items-center justify-center cursor-pointer"
          title={isSidebarCollapsed ? 'Mở rộng menu thanh bên' : 'Thu gọn menu thanh bên'}
        >
          {isSidebarCollapsed ? (
            <PanelLeftOpen size={20} className="text-[#10b981]" />
          ) : (
            <PanelLeftClose size={20} />
          )}
        </button>
        <span className="text-xs font-semibold text-slate-400 hidden sm:inline">
          Cổng Quản trị và Giáo vụ
        </span>
      </div>

      <div className="flex items-center gap-3">
        {/* Help Circle */}
        <button
          type="button"
          onClick={() => setOpenHelp(true)}
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-slate-800 text-slate-400 transition-colors hover:bg-slate-800/60 hover:text-white"
          title="Trợ giúp Quản trị"
          aria-label="Trợ giúp & Hướng dẫn"
        >
          <HelpCircle size={17} />
        </button>

        {/* Notification Bell */}
        <div ref={notificationsRef} className="relative">
          <button
            onClick={() => { setOpenNotifications((p) => !p); setOpenUserMenu(false) }}
            className="w-8 h-8 rounded-full border border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800/60 transition-colors flex items-center justify-center relative"
            title="Thông báo Quản trị"
          >
            <Bell size={17} />
            {unreadCount > 0 && <span className="absolute -right-1 -top-1 inline-flex min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-4 text-white ring-2 ring-slate-800">{unreadCount > 99 ? '99+' : unreadCount}</span>}
          </button>

          {openNotifications && (
            <TeacherNotificationsMenu heading="Thông báo quản trị" notifications={notifications} unreadCount={unreadCount}
              loading={loading} error={error} onRetry={() => void load()} onMarkAllRead={() => void markAllRead()}
              onSelect={selectNotification} accent="emerald"
              onViewAll={() => {
                setOpenNotifications(false)
                navigate('/admin/notifications')
              }} />
          )}
        </div>

        {/* User Profile */}
        <div className="relative">
          <button
            onClick={() => setOpenUserMenu((p) => !p)}
            className="flex items-center gap-2.5 p-1 pr-2 rounded-full hover:bg-slate-800/60 transition-colors"
          >
            <div className="w-8 h-8 rounded-full bg-[#e11d48] text-white font-bold text-xs flex items-center justify-center shrink-0">
              {user?.fullName?.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '—'}
            </div>
            <div className="text-left hidden sm:block">
              <p className="text-xs font-semibold text-white leading-tight">
                {user?.fullName ?? 'Chưa có thông tin'}
              </p>
              <p className="text-[11px] text-slate-400 font-normal leading-none mt-0.5">
                {user?.role === 'EDUCATION_OFFICER' ? 'Giáo vụ' : 'Quản trị viên'}
              </p>
            </div>
            <ChevronDown size={14} className="text-slate-400" />
          </button>

          {openUserMenu && (
            <div
              className="absolute right-0 top-12 z-50 w-72 rounded-2xl border border-slate-800 bg-[#0e1726] p-2 font-sans shadow-2xl animate-in fade-in zoom-in-95 duration-150"
              role="menu"
            >
              {/* Header profile info */}
              <div className="mb-1.5 flex items-center gap-3 rounded-xl border border-slate-800/90 bg-slate-900/70 p-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e11d48] text-xs font-bold text-white shadow-xs">
                  {user?.fullName?.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '—'}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold leading-tight text-white">
                    {user?.fullName ?? 'Chưa có thông tin'}
                  </p>
                  <p className="mt-0.5 truncate text-xs font-normal text-slate-400">
                    {user?.email || (user?.role === 'EDUCATION_OFFICER' ? 'Tài khoản giáo vụ' : 'Tài khoản quản trị')}
                  </p>
                  <span className="mt-1 inline-flex items-center rounded-md border border-[#10b981]/30 bg-[#10b981]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#10b981]">
                    {user?.role === 'EDUCATION_OFFICER' ? 'Giáo vụ' : 'Quản trị viên'}
                  </span>
                </div>
              </div>

              {/* Menu items */}
              <div className="space-y-0.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { setOpenUserMenu(false); navigate('/admin/account') }}
                  className="group flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-slate-200 transition-colors hover:bg-slate-800/70 hover:text-white"
                >
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-800 text-slate-400 transition-colors group-hover:bg-[#10b981]/15 group-hover:text-[#10b981]">
                    <UserRound size={15} />
                  </div>
                  <span>Hồ sơ cá nhân</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { setOpenUserMenu(false); navigate('/admin/account?tab=security') }}
                  className="group flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-slate-200 transition-colors hover:bg-slate-800/70 hover:text-white"
                >
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-800 text-slate-400 transition-colors group-hover:bg-[#10b981]/15 group-hover:text-[#10b981]">
                    <KeyRound size={15} />
                  </div>
                  <span>Đổi mật khẩu</span>
                </button>
              </div>

              {hasMultipleRoles && (
                <div className="space-y-0.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenUserMenu(false)
                      void switchRole()
                    }}
                    disabled={isSwitching}
                    className="group flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-indigo-400 transition-colors hover:bg-slate-800/70 hover:text-indigo-300 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400 transition-colors group-hover:bg-indigo-500/25">
                      {isSwitching ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
                    </div>
                    <span>{isSwitching ? 'Đang chuyển...' : 'Chuyển vai trò'}</span>
                  </button>
                </div>
              )}

              <div className="my-1.5 border-t border-slate-800" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenUserMenu(false)
                  logout()
                }}
                className="group flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-rose-400 transition-colors hover:bg-rose-950/50"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-500/15 text-rose-400 transition-colors group-hover:bg-rose-500/25">
                  <LogOut size={15} />
                </div>
                <span>Đăng xuất</span>
              </button>
            </div>
          )}
        </div>
      </div>

      <RoleHelpModal
        role={user?.role === 'EDUCATION_OFFICER' ? 'EDUCATION_OFFICER' : 'ADMIN'}
        open={openHelp}
        onClose={() => setOpenHelp(false)}
      />
    </header>
  )
}
