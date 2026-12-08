import type { ReactNode } from 'react'

interface AdminPageHeaderProps {
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
  className?: string
}

export default function AdminPageHeader({
  icon,
  title,
  description,
  action,
  className = 'mb-6',
}: AdminPageHeaderProps) {
  return (
    <div className={`${className} flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between`}>
      <div className="flex min-w-0 items-center gap-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
          {icon}
        </div>
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">
            {title}
          </h1>
          <p className="mt-1 text-sm font-normal text-slate-500">
            {description}
          </p>
        </div>
      </div>

      {action && <div className="flex flex-wrap shrink-0 items-center gap-2.5">{action}</div>}
    </div>
  )
}
