import {
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronRight,
  Database,
  FileCheck,
  GraduationCap,
  Home,
  LogOut,
  ScrollText,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useEffect, useLayoutEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useLogout } from '../../../auth/hooks/useLogout'
import { useSidebarState } from '../../../hooks/useSidebarState'
import { useAuthStore } from '../../../store/authStore'
import { useSystemSettingsStore } from '../../../store/systemSettingsStore'
import type { UserPermission } from '../../../types/auth.types'

interface SubNavItem {
  label: string
  icon: ReactNode
  path: string
  badgeCount?: number
  permission?: UserPermission
  adminOnly?: boolean
}

interface NavGroup {
  id: string
  title: string
  items: SubNavItem[]
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    title: 'TỔNG QUAN',
    items: [{ label: 'Dashboard', icon: <Home size={18} />, path: '/admin', adminOnly: true }],
  },
  {
    id: 'academic',
    title: 'HỌC VỤ',
    items: [
      { label: 'Học kỳ và Năm học', icon: <Calendar size={18} />, path: '/admin/academic', permission: 'ACADEMIC_VIEW' },
      { label: 'Bộ môn và Môn học', icon: <BookOpen size={18} />, path: '/admin/academic-structure', permission: 'ACADEMIC_VIEW' },
      { label: 'Lớp học phần và Xếp lớp', icon: <GraduationCap size={18} />, path: '/admin/class-sections', permission: 'ACADEMIC_VIEW' },
    ],
  },
  {
    id: 'accounts',
    title: 'TÀI KHOẢN & PHÂN QUYỀN',
    items: [
      { label: 'Người dùng và Tài khoản', icon: <Users size={18} />, path: '/admin/users', permission: 'USERS_VIEW' },
      { label: 'Phân quyền', icon: <ShieldCheck size={18} />, path: '/admin/permissions', adminOnly: true },
    ],
  },
  {
    id: 'expertise',
    title: 'CHUYÊN MÔN',
    items: [
      {
        label: 'Ngân hàng câu hỏi chung',
        icon: <Database size={18} />,
        path: '/admin/shared-question-bank',
        permission: 'QUESTION_BANK_VIEW',
      },
      {
        label: 'Theo dõi đề thi',
        icon: <FileCheck size={18} />,
        path: '/admin/exams',
        permission: 'EXAMS_VIEW',
      },
      { label: 'Nhóm duyệt đề', icon: <ShieldCheck size={18} />, path: '/admin/review-groups', permission: 'REVIEW_GROUP_VIEW' },
    ],
  },
  {
    id: 'proctoring',
    title: 'TỔ CHỨC THI',
    items: [
      { label: 'Lịch thi và Phân công', icon: <Calendar size={18} />, path: '/admin/exam-schedules', permission: 'SCHEDULES_VIEW' },
      { label: 'Giám sát thi', icon: <ShieldAlert size={18} />, path: '/admin/proctoring', permission: 'MONITORING_VIEW' },
    ],
  },
  {
    id: 'reports',
    title: 'BÁO CÁO',
    items: [{ label: 'Báo cáo', icon: <BarChart3 size={18} />, path: '/admin/reports', permission: 'REPORTS_VIEW' }],
  },
  {
    id: 'system',
    title: 'HỆ THỐNG',
    items: [
      { label: 'Thông báo', icon: <Bell size={18} />, path: '/admin/notifications' },
      { label: 'Audit Log', icon: <ScrollText size={18} />, path: '/admin/audit-logs', permission: 'AUDIT_VIEW' },
      { label: 'Cấu hình', icon: <Settings size={18} />, path: '/admin/settings', permission: 'SETTINGS_VIEW' },
    ],
  },
]

const ALL_ADMIN_GROUP_IDS = ['overview', 'academic', 'accounts', 'expertise', 'proctoring', 'reports', 'system']
const STORAGE_KEY_ADMIN_EXPANDED = 'soes_admin_expanded_groups'
const STORAGE_KEY_ADMIN_SCROLL = 'soes_admin_sidebar_scroll'
const STORAGE_KEY_ADMIN_COLLAPSED = 'soes_admin_is_collapsed'
const failedLogoUrls = new Set<string>()

export let persistentAdminIsCollapsed: boolean = false

export default function AdminSidebar() {
  const navigate = useNavigate()
  const location = useLocation()
  const user = useAuthStore((state) => state.user)
  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) =>
      (!item.adminOnly || user?.role === 'ADMIN') &&
      (!item.permission || user?.permissions?.includes(item.permission)),
    ),
  })).filter((group) => group.items.length > 0)
  const { logout } = useLogout()

  const isNavItemActive = (path: string) => {
    if (path === '/admin') return location.pathname === '/admin'
    return location.pathname === path || location.pathname.startsWith(`${path}/`)
  }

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
    collapsedStorageKey: STORAGE_KEY_ADMIN_COLLAPSED,
    expandedGroupsStorageKey: STORAGE_KEY_ADMIN_EXPANDED,
    scrollStorageKey: STORAGE_KEY_ADMIN_SCROLL,
    defaultExpandedGroupIds: ALL_ADMIN_GROUP_IDS,
  })

  useEffect(() => {
    persistentAdminIsCollapsed = isCollapsed
  }, [isCollapsed])

  useEffect(() => {
    const currentGroup = visibleGroups.find((g) =>
      g.items.some((item) => isNavItemActive(item.path)),
    )
    if (currentGroup && !expandedGroupIds.includes(currentGroup.id)) {
      toggleGroup(currentGroup.id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname])

  useLayoutEffect(() => {
    restoreScroll()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname])

  const systemSettings = useSystemSettingsStore((state) => state.settings)
  const [failedLogo, setFailedLogo] = useState<string | null>(null)
  const compact = isCollapsed && !isMobileOpen

  return (
    <>
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-[1px] lg:hidden"
          onClick={() => setIsMobileOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside
        style={{ backgroundColor: 'rgb(30, 41, 59)' }}
        className={`${
          isMobileOpen
            ? 'fixed inset-y-0 left-0 z-50 flex w-[256px] shadow-2xl'
            : 'hidden lg:flex'
        } ${
          compact ? 'lg:w-16' : 'lg:w-[256px]'
        } z-30 shrink-0 border-r border-slate-700/60 flex-col font-sans transition-[width] duration-200 ease-in-out overflow-hidden select-none text-slate-300`}
      >
      {/* Logo Header */}
      <div className={`h-16 flex items-center border-b border-slate-700/60 shrink-0 overflow-hidden whitespace-nowrap ${
        compact ? 'justify-center px-0' : 'px-4'
      }`}>
        <div className={`flex items-center shrink-0 min-w-0 ${compact ? 'justify-center w-full' : 'gap-3'}`}>
          {systemSettings.logoUrl && failedLogo !== systemSettings.logoUrl && !failedLogoUrls.has(systemSettings.logoUrl) ? (
            <img
              src={systemSettings.logoUrl}
              alt="Logo"
              onError={() => {
                failedLogoUrls.add(systemSettings.logoUrl)
                setFailedLogo(systemSettings.logoUrl)
              }}
              className={`${compact ? 'w-10 h-10' : 'w-11 h-11'} object-contain shrink-0 mx-auto`}
            />
          ) : (
            <div className={`${compact ? 'w-10 h-10 text-lg' : 'w-11 h-11 text-xl'} rounded-xl bg-[#10b981] text-white font-bold flex items-center justify-center shadow-md shadow-[#10b981]/30 shrink-0 mx-auto`}>
              {systemSettings.shortName?.[0] || 'S'}
            </div>
          )}
          {!compact && (
            <div className="flex items-center gap-2 overflow-hidden whitespace-nowrap min-w-0">
              <span className="text-xl font-bold text-white tracking-tight truncate max-w-[110px]" title={systemSettings.organizationName}>
                {systemSettings.shortName || 'SOES'}
              </span>
              <span className="text-[11px] font-semibold text-[#10b981] bg-[#10b981]/15 px-2 py-0.5 rounded-md uppercase shrink-0 border border-[#10b981]/30">
                {user?.role === 'EDUCATION_OFFICER' ? 'Giáo vụ' : 'Quản trị viên'}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Nav Groups - Parent / Child Collapsible */}
      <nav
        ref={navRef}
        onScroll={handleNavScroll}
        className="flex-1 py-3 px-3 space-y-3 overflow-y-auto overflow-x-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {visibleGroups.map((group, groupIdx) => {
          const isGroupExpanded = expandedGroupIds.includes(group.id)

          return (
            <div key={group.id} className="space-y-1">
              {!compact ? (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  className="w-full flex items-center justify-between px-3 py-1 text-[11.5px] font-semibold text-slate-400 uppercase tracking-wider hover:text-slate-200 transition-colors overflow-hidden whitespace-nowrap cursor-pointer"
                  title={`${isGroupExpanded ? 'Thu gọn' : 'Mở rộng'} danh mục ${group.title}`}
                >
                  <span className="truncate">{group.title}</span>
                  {isGroupExpanded ? (
                    <ChevronDown size={14} className="shrink-0 text-slate-400" />
                  ) : (
                    <ChevronRight size={14} className="shrink-0 text-slate-400" />
                  )}
                </button>
              ) : (
                groupIdx > 0 && <div className="border-t border-slate-700/60 my-2" />
              )}

              {(!compact ? isGroupExpanded : true) && (
                <div className="space-y-0.5">
                  {group.items.map((subItem) => {
                    const isActive = isNavItemActive(subItem.path)

                    return (
                      <button
                        type="button"
                        key={subItem.path}
                        onClick={() => navigate(subItem.path)}
                        title={compact ? subItem.label : undefined}
                        className={`w-full flex items-center justify-between ${
                          compact ? 'justify-center px-0 py-2.5' : 'px-3.5 py-2.5'
                        } text-sm font-medium rounded-xl transition-all overflow-hidden whitespace-nowrap cursor-pointer ${
                          isActive
                            ? 'bg-[#10b981] text-white shadow-xs'
                            : 'text-slate-300 hover:bg-slate-700/50 hover:text-white'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="shrink-0 flex items-center justify-center w-5 h-5">
                            {subItem.icon}
                          </span>
                          {!compact && <span className="truncate">{subItem.label}</span>}
                        </div>

                        {!compact && subItem.badgeCount !== undefined && (
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold rounded-full shrink-0 ${
                              isActive
                                ? 'bg-white/20 text-white'
                                : 'bg-[#10b981]/20 text-[#10b981]'
                            }`}
                          >
                            {subItem.badgeCount}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </nav>

      {/* Bottom Profile Section */}
      <div className="p-3 border-t border-slate-700/60 shrink-0">
        <div
          className={`flex items-center ${
            compact ? 'justify-center p-1' : 'justify-between p-2.5'
          } rounded-xl bg-slate-900/60 hover:bg-slate-900/90 transition-colors`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[#e11d48] text-white font-bold text-xs flex items-center justify-center shrink-0">
              {user?.fullName?.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '—'}
            </div>
            {!compact && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-white truncate">
                  {user?.fullName ?? 'Chưa có thông tin'}
                </p>
                <p className="text-[11px] text-slate-400 font-normal truncate">
                  {user?.role === 'EDUCATION_OFFICER' ? 'Giáo vụ' : 'Quản trị viên'}
                </p>
              </div>
            )}
          </div>
          {!compact && (
            <button
              type="button"
              onClick={() => logout()}
              title="Đăng xuất"
              className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg transition-colors shrink-0 cursor-pointer"
            >
              <LogOut size={16} />
            </button>
          )}
        </div>
      </div>
    </aside>
    </>
  )
}
