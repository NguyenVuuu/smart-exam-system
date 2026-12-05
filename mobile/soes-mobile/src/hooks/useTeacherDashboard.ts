import { useCallback, useState } from 'react'
import { useFocusEffect } from 'expo-router'
import { getTeacherDashboard } from '../api/teacher-dashboard.api'
import type { DashboardData } from '../types/teacher-dashboard.types'

export function useTeacherDashboard() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(false)

  const refresh = useCallback(async () => {
    setRefreshing(true)
    try { setData(await getTeacherDashboard()); setError(false) }
    catch { setError(true) }
    finally { setLoading(false); setRefreshing(false) }
  }, [])

  useFocusEffect(useCallback(() => {
    let active = true
    getTeacherDashboard().then((result) => {
      if (active) { setData(result); setError(false) }
    }).catch(() => { if (active) setError(true) }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, []))
  return { data, loading, refreshing, refresh, error }
}
