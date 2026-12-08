import type { ReactNode } from 'react'

interface PortalLayoutProps {
  sidebar: ReactNode
  topBar: ReactNode
  children: ReactNode
  noScroll?: boolean
  mainClassName?: string
}

/**
 * Shared full-viewport shell for Student, Teacher, and Admin/Education Officer portals.
 * Keeps main content full-width when the sidebar is collapsed and provides consistent padding.
 */
export default function PortalLayout({
  sidebar,
  topBar,
  children,
  noScroll = false,
  mainClassName = '',
}: PortalLayoutProps) {
  return (
    <div
      className={`${
        noScroll ? 'fixed inset-0' : 'h-dvh'
      } flex overflow-hidden bg-gray-50 font-sans text-slate-800`}
    >
      {sidebar}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {topBar}
        <main
          className={`min-h-0 min-w-0 w-full flex-1 overflow-x-hidden px-4 py-5 sm:px-6 sm:py-6 lg:px-8 ${
            noScroll ? 'flex flex-col overflow-hidden' : 'overflow-y-auto'
          } ${mainClassName}`}
        >
          {children}
        </main>
      </div>
    </div>
  )
}
