// Load only when opening the viewer: older development builds can still open the app.
export function getWebRtc(): typeof import('react-native-webrtc') {
  try {
    // Native modules must remain lazy so older development builds can show the upgrade message.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('react-native-webrtc') as typeof import('react-native-webrtc')
  } catch {
    throw new Error('Bản ứng dụng này chưa có WebRTC. Vui lòng cài bản Android/iOS được build lại để xem trực tiếp.')
  }
}
