import { BarChart2, BookOpen, CalendarClock, ClipboardList } from 'lucide-react'
import type { StatCard } from '../types/dashboard.types'

const ICON_MAP = {
  subject: { icon: <BookOpen size={20} />, bg: 'bg-blue-50', color: 'text-blue-600' },
  exam: { icon: <ClipboardList size={20} />, bg: 'bg-amber-50', color: 'text-amber-600' },
  gpa: { icon: <BarChart2 size={20} />, bg: 'bg-emerald-50', color: 'text-emerald-600' },
  upcoming: { icon: <CalendarClock size={20} />, bg: 'bg-rose-50', color: 'text-rose-600' },
}

interface DashboardStatCardsProps {
  cards: StatCard[]
}

export default function DashboardStatCards({ cards }: DashboardStatCardsProps) {
  return (
    <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => {
        const { icon, bg, color } = ICON_MAP[card.icon]
        return (
          <div
            key={card.label}
            className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-xs transition-all hover:border-blue-200/80 hover:shadow-sm"
          >
            <div className={`${bg} ${color} flex h-11 w-11 shrink-0 items-center justify-center rounded-xl`}>
              {icon}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-slate-500">{card.label}</p>
              <p className="mt-0.5 text-2xl font-bold leading-tight text-slate-900">{card.value}</p>
            </div>
          </div>
        )
      })}
    </section>
  )
}
