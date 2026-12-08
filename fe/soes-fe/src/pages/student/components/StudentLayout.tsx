import type { ReactNode } from 'react'
import PortalLayout from '../../../components/common/PortalLayout'
import StudentSidebar from './StudentSidebar'
import StudentTopBar from './StudentTopBar'

interface StudentLayoutProps {
  children: ReactNode
  noScroll?: boolean
  mainClassName?: string
}

export default function StudentLayout({
  children,
  noScroll = false,
  mainClassName = '',
}: StudentLayoutProps) {
  return (
    <PortalLayout
      sidebar={<StudentSidebar />}
      topBar={<StudentTopBar />}
      noScroll={noScroll}
      mainClassName={mainClassName}
    >
      {children}
    </PortalLayout>
  )
}
