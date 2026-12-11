import type { MediaStream } from 'react-native-webrtc'
import { getWebRtc } from './rtc'

export function LiveVideo({ stream }: { stream: MediaStream }) {
  const { RTCView } = getWebRtc()
  return <RTCView streamURL={stream.toURL()} objectFit="contain" style={{ flex: 1 }} />
}
