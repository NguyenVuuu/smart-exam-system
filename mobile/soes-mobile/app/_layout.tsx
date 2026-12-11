import { useEffect } from 'react'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import '../global.css'
import { useInitAuth } from '../src/hooks/useInitAuth'
import { usePushNotifications } from '../src/hooks/usePushNotifications'

export default function RootLayout() {
  useInitAuth()
  usePushNotifications()

  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }} />
    </>
  )
}
