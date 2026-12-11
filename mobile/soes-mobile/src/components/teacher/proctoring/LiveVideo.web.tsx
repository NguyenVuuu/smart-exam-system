import { useEffect, useRef } from 'react'
import type { MediaStream } from 'react-native-webrtc'

export function LiveVideo({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const video = ref.current
    if (!video) return
    video.srcObject = stream as unknown as globalThis.MediaStream
    void video.play().catch(() => undefined)
    return () => { video.srcObject = null }
  }, [stream])
  return <video ref={ref} autoPlay playsInline muted style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
}
