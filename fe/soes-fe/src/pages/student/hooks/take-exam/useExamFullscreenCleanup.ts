import { useEffect, useRef } from 'react'

/** Release fullscreen when leaving the attempt, after integrity listeners stop. */
export function useExamFullscreenCleanup() {
  const pendingExitRef = useRef<number | undefined>(undefined)

  useEffect(() => {
    // React StrictMode replays effects without actually leaving the attempt.
    window.clearTimeout(pendingExitRef.current)
    return () => {
      pendingExitRef.current = window.setTimeout(() => {
        if (!document.fullscreenElement || !document.exitFullscreen) return
        void document.exitFullscreen().catch(() => {
          // Browser cleanup must not prevent showing the submitted result.
        })
      }, 0)
    }
  }, [])
}
