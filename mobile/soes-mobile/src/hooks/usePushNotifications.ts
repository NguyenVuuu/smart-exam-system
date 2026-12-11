import { useEffect, useRef } from 'react'
import { Platform } from 'react-native'
import Constants from 'expo-constants'
import * as Device from 'expo-device'
import * as Notifications from 'expo-notifications'
import { router } from 'expo-router'
import { registerPushToken, unregisterPushToken } from '../api/notifications.api'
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

function navigateToNotifications(role?: string | null) {
  if (role === 'TEACHER') {
    router.push('/(app)/(teacher)/notifications')
  } else if (role === 'STUDENT') {
    router.push('/(app)/(student)/notifications')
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
      navigateToNotifications(userRole)
    }

    void Notifications.getLastNotificationResponseAsync()
      .then(handleResponse)
      .catch(() => undefined)

    const subscription = Notifications.addNotificationResponseReceivedListener(handleResponse)
    return () => { subscription.remove() }
  }, [isAuthenticated, userRole])
}
