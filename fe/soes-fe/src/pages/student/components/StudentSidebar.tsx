import {
  Bell,
  BookOpen,
  Bot,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Settings,
} from 'lucide-react'
import React, { useEffect, useLayoutEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { getSocket } from '../../../api/socket'
import { useLogout } from '../../../auth/hooks/useLogout'
import { useSidebarState } from '../../../hooks/useSidebarState'
import { useAuthStore } from '../../../store/authStore'
import { useSystemSettingsStore } from '../../../store/systemSettingsStore'
import { getStudentNotifications } from '../api/student-portal.api'

interface NavItem {
  label: string
  icon: React.ReactNode
  path: string
}

interface NavGroup {
  id: string
  title: string
  items: NavItem[]
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    title: 'TỔNG QUAN',
    items: [
      { label: 'Trang chủ', icon: <LayoutDashboard size={19} />, path: '/student' },
    ],
  },
  {
    id: 'learning',
    title: 'HỌC TẬP',
    items: [
      { label: 'Lớp học phần', icon: <BookOpen size={19} />, path: '/student/subjects' },
      { label: 'Bài thi', icon: <ClipboardList size={19} />, path: '/student/exams' },
      { label: 'Trợ lý học tập', icon: <Bot size={19} />, path: '/student/learning' },
    ],
  },
  {
    id: 'result',
    title: 'KẾT QUẢ',
    items: [
      { label: 'Điểm số', icon: <GraduationCap size={19} />, path: '/student/scores' },
    ],
  },
  {
    id: 'info',
    title: 'THÔNG TIN',
    items: [
      { label: 'Thông báo', icon: <Bell size={19} />, path: '/student/notifications' },
      { label: 'Cài đặt', icon: <Settings size={19} />, path: '/student/settings' },
    ],
  },
]

const ALL_STUDENT_GROUP_IDS = ['overview', 'learning', 'result', 'info']
const STORAGE_KEY_STUDENT_EXPANDED = 'soes_student_expanded_groups'
const STORAGE_KEY_STUDENT_SCROLL = 'soes_student_sidebar_scroll'
const STORAGE_KEY_STUDENT_COLLAPSED = 'soes_student_is_collapsed'

export let persistentStudentIsCollapsed = false

function isStudentNavItemActive(pathname: string, itemPath: string) {
  if (itemPath === '/student') return pathname === '/student'
  if (itemPath === '/student/exams') {
    return pathname === itemPath
      || pathname.includes('/exam-schedules/')
      || pathname.endsWith('/take')
      || pathname.endsWith('/result')
  }
  if (itemPath === '/student/subjects') {
    return pathname === itemPath
      || pathname.startsWith('/student/courses/')
      || (pathname.startsWith('/student/course-offerings/') && !pathname.includes('/exam-schedules/'))
  }
  return pathname === itemPath || pathname.startsWith(`${itemPath}/`)
}

export default function StudentSidebar() {
  const navigate = useNavigate()
  const location = useLocation()
  const user = useAuthStore((state) => state.user)
  const { logout } = useLogout()
  const systemSettings = useSystemSettingsStore((state) => state.settings)
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(false)

  const {
    navRef,
    isCollapsed,
    isMobileOpen,
    setIsMobileOpen,
    expandedGroupIds,
    toggleGroup,
    restoreScroll,
    handleNavScroll,
  } = useSidebarState({
    collapsedStorageKey: STORAGE_KEY_STUDENT_COLLAPSED,
    expandedGroupsStorageKey: STORAGE_KEY_STUDENT_EXPANDED,
    scrollStorageKey: STORAGE_KEY_STUDENT_SCROLL,
    defaultExpandedGroupIds: ALL_STUDENT_GROUP_IDS,
  })

  useEffect(() => {
    persistentStudentIsCollapsed = isCollapsed
  }, [isCollapsed])

  useEffect(() => {
    const currentGroup = NAV_GROUPS.find((group) =>
      group.items.some((item) => isStudentNavItemActive(location.pathname, item.path)),
    )
    if (!currentGroup || expandedGroupIds.includes(currentGroup.id)) return
    toggleGroup(currentGroup.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname])

  useLayoutEffect(() => {
    restoreScroll()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname])

  useEffect(() => {
    let active = true
    const refreshUnread = () => {
      void getStudentNotifications({ page: 1, pageSize: 1, unreadOnly: true })
        .then((data) => {
          if (active) setHasUnreadNotifications(data.pagination.totalItems > 0)
        })
        .catch(() => {
          if (active) setHasUnreadNotifications(false)
        })
    }
    const handleNotificationCreated = () => setHasUnreadNotifications(true)

    refreshUnread()
    const socket = getSocket()
    socket.on('notification:created', handleNotificationCreated)
    window.addEventListener('student-notifications:changed', refreshUnread)
    return () => {
      active = false
      socket.off('notification:created', handleNotificationCreated)
      window.removeEventListener('student-notifications:changed', refreshUnread)
    }
  }, [])

  const initials = getInitials(user?.fullName)
  const compact = isCollapsed && !isMobileOpen

  return (
    <>
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-[1px] lg:hidden"
          onClick={() => setIsMobileOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside
        className={`${
          isMobileOpen
            ? 'fixed inset-y-0 left-0 z-50 flex w-[256px] shadow-2xl'
            : 'hidden lg:flex'
        } ${
          compact ? 'lg:w-16' : 'lg:w-[256px]'
        } z-30 shrink-0 select-none flex-col overflow-hidden border-r border-gray-100 bg-white font-sans text-slate-600 transition-[width] duration-200 ease-in-out`}
      >
      <div className={`h-16 flex items-center border-b border-gray-100 shrink-0 overflow-hidden whitespace-nowrap ${
        compact ? 'justify-center px-0' : 'px-4'
      }`}>
        <div className={`flex items-center shrink-0 min-w-0 ${compact ? 'justify-center w-full' : 'gap-3'}`}>
          {systemSettings.logoUrl ? (
            <img
              src={systemSettings.logoUrl}
              alt="Logo"
              className={`${compact ? 'w-10 h-10' : 'w-11 h-11'} object-contain shrink-0 mx-auto`}
            />
          ) : (
            <div className={`${compact ? 'w-10 h-10 text-lg' : 'w-11 h-11 text-xl'} rounded-xl bg-blue-600 text-white font-bold flex items-center justify-center shadow-md shadow-blue-200/50 shrink-0 mx-auto`}>
              {systemSettings.shortName?.[0] || 'S'}
            </div>
          )}
          {!compact && (
            <div className="flex min-w-0 items-center gap-2 overflow-hidden whitespace-nowrap">
              <span className="text-xl font-bold text-gray-900 tracking-tight truncate max-w-[110px]" title={systemSettings.organizationName}>
                {systemSettings.shortName || 'SOES'}
              </span>
              <span className="text-[11px] font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md uppercase shrink-0">
                Sinh viên
              </span>
            </div>
          )}
        </div>
      </div>

      <nav
        ref={navRef}
        onScroll={handleNavScroll}
        className="flex-1 space-y-3 overflow-y-auto overflow-x-hidden px-3 py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {NAV_GROUPS.map((group, groupIndex) => {
          const isGroupExpanded = expandedGroupIds.includes(group.id)

          return (
            <div key={group.id} className="space-y-1">
              {!compact ? (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  className="flex w-full items-center justify-between overflow-hidden whitespace-nowrap px-3 py-1 text-[11.5px] font-semibold uppercase tracking-wider text-slate-400 transition-colors hover:text-slate-700 cursor-pointer"
                  title={`${isGroupExpanded ? 'Thu gọn' : 'Mở rộng'} nhóm ${group.title}`}
                >
                  <span className="truncate">{group.title}</span>
                  {isGroupExpanded ? (
                    <ChevronDown size={14} className="shrink-0 text-gray-400" />
                  ) : (
                    <ChevronRight size={14} className="shrink-0 text-gray-400" />
                  )}
                </button>
              ) : (
                groupIndex > 0 && <div className="my-2 border-t border-gray-100" />
              )}

              {(!compact ? isGroupExpanded : true) && (
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const isActive = isStudentNavItemActive(location.pathname, item.path)

                    return (
                      <button
                        type="button"
                        key={item.path}
                        onClick={() => navigate(item.path)}
                        title={compact ? item.label : undefined}
                        className={`flex w-full items-center overflow-hidden whitespace-nowrap rounded-xl text-[14px] font-medium transition-all cursor-pointer ${
                          compact ? 'justify-center px-0 py-2.5' : 'gap-3 px-3.5 py-2.5'
                        } ${
                          isActive
                            ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20 font-semibold'
                            : 'text-slate-600 hover:bg-gray-50 hover:text-slate-900'
                        }`}
                      >
                        <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
                          {item.icon}
                          {item.path === '/student/notifications' && hasUnreadNotifications && (
                            <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-rose-500" />
                          )}
                        </span>
                        {!compact && <span className="truncate">{item.label}</span>}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </nav>

      {!compact && (
        <div className="shrink-0 border-t border-gray-100 p-3">
          <div className="flex items-center justify-between rounded-xl bg-gray-50 p-2 transition-colors hover:bg-gray-100">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-semibold text-white">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-950">
                  {user?.fullName ?? 'Sinh viên'}
                </p>
                <p className="truncate text-[11px] font-normal text-slate-500">
                  {user?.studentCode || 'Sinh viên'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => logout()}
              title="Đăng xuất"
              className="shrink-0 rounded-lg p-1.5 text-gray-400 transition-colors hover:text-rose-600 cursor-pointer"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      )}
    </aside>
    </>
  )
}

function getInitials(name?: string | null) {
  if (!name) return 'SV'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'SV'
  const first = parts[0]?.[0] ?? ''
  const last = parts.length > 1 ? parts[parts.length - 1]?.[0] ?? '' : ''
  return `${first}${last}`.toLocaleUpperCase('vi')
}
