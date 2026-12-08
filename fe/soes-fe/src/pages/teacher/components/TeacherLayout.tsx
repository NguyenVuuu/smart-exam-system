import type { ReactNode } from 'react'
import PortalLayout from '../../../components/common/PortalLayout'
import TeacherSidebar from './TeacherSidebar'
import TeacherTopBar from './TeacherTopBar'

interface TeacherLayoutProps {
  children: ReactNode
  noScroll?: boolean
  mainClassName?: string
}

export default function TeacherLayout({
  children,
  noScroll = false,
  mainClassName = '',
}: TeacherLayoutProps) {
  return (
    <PortalLayout
      sidebar={<TeacherSidebar />}
      topBar={<TeacherTopBar />}
      noScroll={noScroll}
      mainClassName={mainClassName}
    >
      {children}
    </PortalLayout>
  )
}
