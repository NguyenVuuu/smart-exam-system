interface AdminSegmentedTabsProps<T extends string> {
  value: T
  tabs: Array<{ value: T; label: string }>
  onChange: (value: T) => void
  className?: string
}

export default function AdminSegmentedTabs<T extends string>({
  value,
  tabs,
  onChange,
  className = '',
}: AdminSegmentedTabsProps<T>) {
  return (
    <div className={`inline-flex max-w-full overflow-x-auto rounded-full bg-white p-1 shadow-sm ring-1 ring-gray-100 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`}>
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          onClick={() => onChange(tab.value)}
          className={`min-w-fit flex-1 cursor-pointer whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition-all sm:min-w-32 sm:px-5 sm:text-sm ${
            value === tab.value
              ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-500/20'
              : 'text-slate-700 hover:bg-gray-50 hover:text-slate-950'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}
