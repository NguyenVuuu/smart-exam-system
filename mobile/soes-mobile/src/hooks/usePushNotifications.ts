import { useEffect, useRef } from 'react'
import { Platform } from 'react-native'
import Constants from 'expo-constants'
import * as Device from 'expo-device'
import * as Notifications from 'expo-notifications'
import { router } from 'expo-router'
import { markNotificationReadById, registerPushToken, unregisterPushToken } from '../api/notifications.api'
import { resolveStudentNotificationLink } from '../navigation/student-notification-links'
import { resolveTeacherNotificationLink } from '../navigation/teacher-notification-links'
import { useAuthStore } from '../store/authStore'

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
})

async function obtainExpoPushToken(): Promise<string | null> {
  if (Platform.OS === 'web' || !Device.isDevice) return null

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Thông báo SOES',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#2563eb',
    })
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync()
  let finalStatus = existingStatus
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync()
    finalStatus = status
  }
  if (finalStatus !== 'granted') return null

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId
  if (!projectId) return null

  const tokenData = await Notifications.getExpoPushTokenAsync({ projectId })
  return tokenData.data || null
}

function navigateFromPushNotification(
  role: string | null | undefined,
  link: string | null,
  title: string | null,
  body: string | null,
) {
  if (role === 'TEACHER') {
    const target = resolveTeacherNotificationLink(link, title ?? undefined)
    router.push((target ?? '/(app)/(teacher)/notifications') as never)
    return
  }
  if (role === 'STUDENT') {
    const target = resolveStudentNotificationLink(link, title, body)
    router.push((target ?? '/(app)/(student)/notifications') as never)
  }
}

export function usePushNotifications() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const userId = useAuthStore((s) => s.user?.id)
  const userRole = useAuthStore((s) => s.user?.role)
  const registeredTokenRef = useRef<string | null>(null)
  const lastHandledResponseIdRef = useRef<string | null>(null)

  useEffect(() => {
    let cancelled = false

    async function syncToken() {
      if (!isAuthenticated || !userId) {
        if (registeredTokenRef.current) {
          const prev = registeredTokenRef.current
          registeredTokenRef.current = null
          void unregisterPushToken(prev).catch(() => undefined)
        }
        return
      }

      try {
        const token = await obtainExpoPushToken()
        if (cancelled || !token) return
        registeredTokenRef.current = token
        await registerPushToken(token)
      } catch {
        // Non-blocking: missing google-services.json in local dev should not break app usage
      }
    }

    void syncToken()
    return () => { cancelled = true }
  }, [isAuthenticated, userId])

  useEffect(() => {
    if (!isAuthenticated || !userRole) return

    const handleResponse = (response: Notifications.NotificationResponse | null) => {
      if (!response) return
      const responseId = response.notification.request.identifier
      if (lastHandledResponseIdRef.current === responseId) return
      lastHandledResponseIdRef.current = responseId

      const content = response.notification.request.content
      const data = (content.data ?? {}) as Record<string, unknown>
      const notificationId = typeof data.notificationId === 'string' ? data.notificationId : null
      const link = typeof data.link === 'string' ? data.link : null
      const title = typeof data.title === 'string' ? data.title : content.title ?? null
      const body = content.body ?? null

      if (notificationId) {
        void markNotificationReadById(notificationId).catch(() => undefined)
      }
      navigateFromPushNotification(userRole, link, title, body)
    }

    void Notifications.getLastNotificationResponseAsync()
      .then(handleResponse)
      .catch(() => undefined)

    const subscription = Notifications.addNotificationResponseReceivedListener(handleResponse)
    return () => { subscription.remove() }
  }, [isAuthenticated, userRole])
}
