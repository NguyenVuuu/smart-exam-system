import DashboardAnalytics from './components/DashboardAnalytics'
import DashboardGreeting from './components/DashboardGreeting'
import DashboardStatCards from './components/DashboardStatCards'
import NotificationList from './components/NotificationList'
import StudentLayout from './components/StudentLayout'
import UpcomingExamList from './components/UpcomingExamList'
import { useDashboardAnalytics } from './hooks/useDashboardAnalytics'
import { useStudentDashboard } from './hooks/useStudentDashboard'

export default function StudentDashboard() {
  const { isLoading, error, fullName, statCards, analyticsItems, upcomingExams, notifications } =
    useStudentDashboard()

  const analyticsProps = useDashboardAnalytics(analyticsItems)

  return (
    <StudentLayout mainClassName="space-y-6">
      {isLoading ? (
        <DashboardSkeleton />
      ) : error ? (
        <div className="flex h-40 items-center justify-center">
          <p className="text-sm text-red-500">{error}</p>
        </div>
      ) : (
        <>
          <DashboardGreeting fullName={fullName} />
          <DashboardStatCards cards={statCards} />
          <DashboardAnalytics {...analyticsProps} />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <UpcomingExamList exams={upcomingExams} />
            <NotificationList notifications={notifications} />
          </div>
        </>
      )}
    </StudentLayout>
  )
}

function DashboardSkeleton() {
  return (
    <div className="animate-pulse space-y-5">
      <div className="h-10 w-64 rounded-lg bg-gray-200" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-20 rounded-xl bg-gray-200" />
        ))}
      </div>
      <div className="h-64 rounded-xl bg-gray-200" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="h-40 rounded-xl bg-gray-200" />
        <div className="h-40 rounded-xl bg-gray-200" />
      </div>
    </div>
  )
}
