import type { ReactNode } from 'react'
import PortalLayout from '../../../components/common/PortalLayout'
import { useSyncBackofficePermissions } from '../../../auth/hooks/useSyncBackofficePermissions'
import AdminSidebar from './AdminSidebar'
import AdminTopBar from './AdminTopBar'

interface AdminLayoutProps {
  children: ReactNode
  noScroll?: boolean
}

export default function AdminLayout({ children, noScroll = false }: AdminLayoutProps) {
  useSyncBackofficePermissions()
  return (
    <PortalLayout
      sidebar={<AdminSidebar />}
      topBar={<AdminTopBar />}
      noScroll={noScroll}
    >
      {children}
    </PortalLayout>
  )
}
