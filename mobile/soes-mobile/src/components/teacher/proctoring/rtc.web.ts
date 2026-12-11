export function getWebRtc(): typeof import('react-native-webrtc') {
  if (!globalThis.RTCPeerConnection) throw new Error('Trình duyệt này không hỗ trợ xem trực tiếp.')
  // The signaling hook uses the WebRTC subset shared by browsers and native.
  return {
    RTCPeerConnection: globalThis.RTCPeerConnection,
    RTCSessionDescription: globalThis.RTCSessionDescription,
    RTCIceCandidate: globalThis.RTCIceCandidate,
    MediaStream: globalThis.MediaStream,
  } as unknown as typeof import('react-native-webrtc')
}
