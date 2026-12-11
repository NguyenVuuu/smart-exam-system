import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { useFocusEffect } from 'expo-router'
import type { Socket } from 'socket.io-client'
import type { MediaStream, RTCPeerConnection, RTCIceCandidate, RTCSessionDescription } from 'react-native-webrtc'
import { apiClient } from '../api/client'
import { endProctoringLive, listProctoringStudents } from '../api/teacher-proctoring.api'
import { getTeacherSocket } from '../api/teacher-proctoring.socket'
import { getWebRtc } from '../components/teacher/proctoring/rtc'
import type { LiveStreamType, ProctoringStudent } from '../types/teacher-proctoring.types'
import { canWatchLive } from '../utils/liveProctoring'

type Candidate = ConstructorParameters<typeof RTCIceCandidate>[0]
type Offer = { id: string; offer?: ConstructorParameters<typeof RTCSessionDescription>[0] | null }
type Ack<T> = { ok: boolean; data?: T; error?: string }
type Selection = { student: ProctoringStudent; streamType: LiveStreamType }
type Presence = Partial<Pick<ProctoringStudent, 'attemptStatus' | 'isOnline' | 'webcamStatus' | 'screenShareStatus' | 'lastHeartbeatAt'>>
type SnapshotTicket = { id: number; revision: number; scope: number }

function presenceOf(student: Partial<ProctoringStudent> | undefined): Presence {
  if (!student) return {}
  return Object.fromEntries(['attemptStatus', 'isOnline', 'webcamStatus', 'screenShareStatus', 'lastHeartbeatAt']
    .flatMap(key => student[key as keyof ProctoringStudent] === undefined ? [] : [[key, student[key as keyof ProctoringStudent]]]))
}

function request<T>(socket: Socket, event: string, payload: object): Promise<T> {
  return new Promise((resolve, reject) => {
    socket.timeout(8_000).emit(event, payload, (error: Error | null, response?: Ack<T>) => {
      if (error) reject(new Error('Máy chủ giám sát không phản hồi. Vui lòng thử lại.'))
      else if (!response?.ok) reject(new Error(response?.error || 'Không thể thực hiện yêu cầu giám sát.'))
      else resolve(response.data as T)
    })
  })
}

export function useTeacherLiveProctoring(scheduleId: string) {
  const [students, setStudents] = useState<ProctoringStudent[]>([])
  const [studentsLoading, setStudentsLoading] = useState(true)
  const [studentsError, setStudentsError] = useState<string | null>(null)
  const [realtime, setRealtime] = useState(false)
  const [selection, setSelection] = useState<Selection | null>(null)
  const [status, setStatus] = useState<'IDLE' | 'REQUESTING' | 'CONNECTING' | 'CONNECTED'>('IDLE')
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [error, setError] = useState<string | null>(null)
  const socketRef = useRef<Socket | null>(null)
  const peerRef = useRef<RTCPeerConnection | null>(null)
  const sessionRef = useRef<string | null>(null)
  const selectionRef = useRef<Selection | null>(null)
  const generation = useRef(0)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const keepAliveRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const statsRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const answeringRef = useRef<RTCPeerConnection | null>(null)
  const pendingOffer = useRef<Offer | null>(null)
  const candidates = useRef<{ sessionId: string; candidate: Candidate }[]>([])
  const studentsRef = useRef<ProctoringStudent[]>([])
  const aliveRef = useRef(false)
  const focusedRef = useRef(false)
  const foregroundRef = useRef(AppState.currentState !== 'background' && AppState.currentState !== 'inactive')
  const scopeRef = useRef(0)
  const snapshotIdRef = useRef(0)
  const appliedSnapshotRef = useRef(0)
  const presenceRevisionRef = useRef(0)
  const presenceChangesRef = useRef(new Map<string, { revision: number; patch: Presence }>())
  const joinRef = useRef<(() => void) | null>(null)

  const stop = useCallback(() => {
    generation.current++
    if (timerRef.current) clearTimeout(timerRef.current)
    if (keepAliveRef.current) clearInterval(keepAliveRef.current)
    if (statsRef.current) clearInterval(statsRef.current)
    timerRef.current = null
    keepAliveRef.current = null
    statsRef.current = null
    answeringRef.current = null
    const id = sessionRef.current
    sessionRef.current = null
    selectionRef.current = null
    pendingOffer.current = null
    candidates.current = []
    const peer = peerRef.current
    peerRef.current = null
    peer?.close()
    if (id) {
      if (socketRef.current?.connected) socketRef.current.emit('live:end', { sessionId: id })
      void endProctoringLive(id).catch(() => undefined)
    }
    setSelection(null)
    setStream(null)
    setStatus('IDLE')
  }, [])

  const fail = useCallback((message: string) => {
    stop()
    setError(message)
  }, [stop])

  const handleOffer = useCallback(async (offer: Offer) => {
    const peer = peerRef.current
    if (!peer || !offer.offer) return
    if (!sessionRef.current) {
      pendingOffer.current = offer
      return
    }
    if (offer.id !== sessionRef.current || peer.remoteDescription || answeringRef.current === peer) return
    answeringRef.current = peer
    try {
      setStatus('CONNECTING')
      const rtc = getWebRtc()
      await peer.setRemoteDescription(new rtc.RTCSessionDescription(offer.offer))
      if (peerRef.current !== peer) return
      const queued = candidates.current
      candidates.current = []
      for (const item of queued) {
        if (peerRef.current !== peer) return
        if (item.sessionId === offer.id) await peer.addIceCandidate(new rtc.RTCIceCandidate(item.candidate))
      }
      if (peerRef.current !== peer) return
      const answer = await peer.createAnswer()
      if (peerRef.current !== peer) return
      await peer.setLocalDescription(answer)
      if (peerRef.current !== peer || !socketRef.current) return
      await request(socketRef.current, 'live:teacher_answer', { sessionId: offer.id, answer })
    } catch {
      if (peerRef.current === peer) fail('Không thể thiết lập camera/màn hình. Vui lòng thử lại.')
    }
  }, [fail])

  const applyStudents = useCallback((items: ProctoringStudent[]) => {
    studentsRef.current = items
    setStudents(items)
    const selected = selectionRef.current
    if (selected && !canWatchLive(items.find(item => item.attemptId === selected.student.attemptId), selected.streamType)) {
      fail('Sinh viên đã ngắt kết nối, kết thúc bài thi hoặc dừng camera/màn hình đang xem.')
    }
  }, [fail])

  const beginSnapshot = useCallback((): SnapshotTicket => ({
    id: ++snapshotIdRef.current, revision: presenceRevisionRef.current, scope: scopeRef.current,
  }), [])
  const currentSnapshot = useCallback((ticket: SnapshotTicket) => aliveRef.current &&
    ticket.scope === scopeRef.current && ticket.id >= appliedSnapshotRef.current, [])
  const applySnapshot = useCallback((items: ProctoringStudent[], ticket: SnapshotTicket) => {
    if (!currentSnapshot(ticket)) return
    appliedSnapshotRef.current = ticket.id
    // Events received after this request started take precedence over its older snapshot.
    applyStudents(items.map(item => {
      const change = presenceChangesRef.current.get(item.attemptId)
      return change && change.revision > ticket.revision ? { ...item, ...change.patch } : item
    }))
    setStudentsError(null)
    setStudentsLoading(false)
  }, [applyStudents, currentSnapshot])

  const loadStudents = useCallback(async () => {
    if (!aliveRef.current) return
    const ticket = beginSnapshot()
    try {
      applySnapshot(await listProctoringStudents(scheduleId), ticket)
    } catch {
      if (currentSnapshot(ticket)) setStudentsError('Không thể tải danh sách sinh viên.')
    } finally {
      if (currentSnapshot(ticket)) setStudentsLoading(false)
    }
  }, [scheduleId, applySnapshot, beginSnapshot, currentSnapshot])

  const reload = useCallback(() => {
    setStudentsLoading(true)
    return loadStudents()
  }, [loadStudents])

  useEffect(() => {
    let active = true
    aliveRef.current = true
    const effectScope = ++scopeRef.current
    let socket: Socket | null = null
    let joinGeneration = 0
    let joinRetry: ReturnType<typeof setTimeout> | undefined
    let rosterTimer: ReturnType<typeof setTimeout> | undefined
    let rosterRunning = false
    let rosterDirty = false
    const requestedAttempts = new Set<string>()
    const scheduleRosterRefresh = () => {
      if (!active || !focusedRef.current || !foregroundRef.current || rosterRunning || rosterTimer !== undefined) return
      // Combine a burst of new-student events into one authorized roster request.
      rosterTimer = setTimeout(() => {
        rosterTimer = undefined
        if (!active || !focusedRef.current || !foregroundRef.current) return
        rosterRunning = true
        rosterDirty = false
        void loadStudents().finally(() => {
          rosterRunning = false
          if (rosterDirty) scheduleRosterRefresh()
        })
      }, 100)
    }
    const discoverAttempt = (attemptId: string) => {
      const known = studentsRef.current.find(item => item.attemptId === attemptId)
      if (known?.isOnline && known.attemptStatus === 'IN_PROGRESS') return
      if (!active || !focusedRef.current || !foregroundRef.current || requestedAttempts.has(attemptId)) return
      requestedAttempts.add(attemptId)
      rosterDirty = true
      scheduleRosterRefresh()
    }
    const join = () => {
      if (!socket?.connected || !active) return
      clearTimeout(joinRetry)
      const currentJoin = ++joinGeneration
      const ticket = beginSnapshot()
      void request<{ items: ProctoringStudent[] }>(socket, 'proctoring:join_schedule', { scheduleId })
        .then(data => {
          if (!active || !socket?.connected || currentJoin !== joinGeneration) return
          applySnapshot(data.items, ticket)
          setRealtime(true)
        }).catch(() => {
          if (!active || currentJoin !== joinGeneration) return
          setRealtime(false)
          if (socket?.connected) joinRetry = setTimeout(join, 5_000)
        })
    }
    joinRef.current = join
    const disconnect = () => {
      joinGeneration++
      clearTimeout(joinRetry)
      setRealtime(false)
      if (selectionRef.current) fail('Kết nối giám sát bị ngắt. Vui lòng mở lại sau khi có mạng.')
    }
    const previousPresence = (attemptId: string) => studentsRef.current.find(item => item.attemptId === attemptId) ??
      presenceChangesRef.current.get(attemptId)?.patch
    const recordPresence = (attemptId: string, patch: Presence) => {
      const merged = { ...presenceOf(previousPresence(attemptId)), ...patch }
      presenceChangesRef.current.set(attemptId, { revision: ++presenceRevisionRef.current, patch: merged })
      applyStudents(studentsRef.current.map(student => student.attemptId === attemptId ? { ...student, ...merged } : student))
    }
    const heartbeat = (payload: Presence & { attemptId: string; scheduleId?: string }) => {
      if (payload.scheduleId && payload.scheduleId !== scheduleId) return
      const previous = previousPresence(payload.attemptId)
      if (previous?.attemptStatus && previous.attemptStatus !== 'IN_PROGRESS') return
      if (payload.lastHeartbeatAt && previous?.lastHeartbeatAt && Date.parse(payload.lastHeartbeatAt) < Date.parse(previous.lastHeartbeatAt)) return
      recordPresence(payload.attemptId, presenceOf(payload))
      discoverAttempt(payload.attemptId)
    }
    const violationCreated = (payload: { attemptId?: string; scheduleId?: string }) => {
      if (!payload.attemptId || (payload.scheduleId && payload.scheduleId !== scheduleId)) return
      discoverAttempt(payload.attemptId)
    }
    const offline = (payload: { attemptId: string; attemptStatus?: string; scheduleId?: string; lastHeartbeatAt?: string }) => {
      if (payload.scheduleId && payload.scheduleId !== scheduleId) return
      const previous = previousPresence(payload.attemptId)
      const terminal = payload.attemptStatus && payload.attemptStatus !== 'IN_PROGRESS'
      if (!terminal && payload.lastHeartbeatAt && previous?.lastHeartbeatAt && Date.parse(payload.lastHeartbeatAt) < Date.parse(previous.lastHeartbeatAt)) return
      recordPresence(payload.attemptId, {
        ...presenceOf(payload), isOnline: false,
        ...(previous?.webcamStatus === 'ACTIVE' ? { webcamStatus: 'DISCONNECTED' } : {}),
        ...(previous?.screenShareStatus === 'ACTIVE' ? { screenShareStatus: 'STOPPED' } : {}),
      })
    }
    const candidate = (payload: { sessionId: string; candidate: Candidate }) => {
      const peer = peerRef.current
      if (!peer || (sessionRef.current && payload.sessionId !== sessionRef.current)) return
      if (!sessionRef.current || !peer.remoteDescription) {
        if (candidates.current.length < 64) candidates.current.push(payload)
      } else {
        void peer.addIceCandidate(new (getWebRtc().RTCIceCandidate)(payload.candidate))
          .catch(() => { if (peerRef.current === peer) fail('Không thể kết nối luồng trực tiếp. Vui lòng thử lại.') })
      }
    }
    const ended = (payload: { id: string }) => {
      if (payload.id === sessionRef.current) fail('Phiên xem trực tiếp đã kết thúc.')
    }
    void getTeacherSocket().then(next => {
      if (!active) return
      socket = next
      socketRef.current = next
      next.on('connect', join)
      next.on('disconnect', disconnect)
      next.on('student:heartbeat', heartbeat)
      next.on('student:offline', offline)
      next.on('violation:created', violationCreated)
      next.on('live:offer', handleOffer)
      next.on('live:student_candidate', candidate)
      next.on('live:ended', ended)
      if (next.connected) join()
    }).catch(() => { if (active) setRealtime(false) })
    return () => {
      active = false
      aliveRef.current = false
      scopeRef.current = effectScope + 1
      joinGeneration++
      clearTimeout(joinRetry)
      clearTimeout(rosterTimer)
      joinRef.current = null
      stop()
      socket?.emit('proctoring:leave_schedule', { scheduleId })
      socket?.off('connect', join)
      socket?.off('disconnect', disconnect)
      socket?.off('student:heartbeat', heartbeat)
      socket?.off('student:offline', offline)
      socket?.off('violation:created', violationCreated)
      socket?.off('live:offer', handleOffer)
      socket?.off('live:student_candidate', candidate)
      socket?.off('live:ended', ended)
      socketRef.current = null
    }
  }, [scheduleId, stop, fail, handleOffer, applyStudents, applySnapshot, beginSnapshot, loadStudents])

  useFocusEffect(useCallback(() => {
    focusedRef.current = true
    foregroundRef.current = AppState.currentState !== 'background' && AppState.currentState !== 'inactive'
    void loadStudents()
    joinRef.current?.()
    // Reconcile missed socket events and discover newly started attempts without a page reload.
    const timer = setInterval(() => {
      if (foregroundRef.current) void loadStudents()
    }, 10_000)
    return () => {
      focusedRef.current = false
      clearInterval(timer)
      stop()
    }
  }, [stop, loadStudents]))
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => {
      foregroundRef.current = state === 'active'
      if (state !== 'active') stop()
      else if (focusedRef.current) {
        void loadStudents()
        joinRef.current?.()
      }
    })
    return () => listener.remove()
  }, [stop, loadStudents])

  const start = async (student: ProctoringStudent, streamType: LiveStreamType) => {
    stop()
    setError(null)
    const socket = socketRef.current
    if (!socket?.connected || !realtime) {
      setError('Chưa kết nối được máy chủ giám sát.')
      return
    }
    const latest = studentsRef.current.find(item => item.attemptId === student.attemptId)
    if (!canWatchLive(latest, streamType)) {
      setError('Sinh viên đã ngắt kết nối hoặc chưa bật camera/chia sẻ màn hình.')
      void loadStudents()
      return
    }
    const current = generation.current
    selectionRef.current = { student, streamType }
    setSelection(selectionRef.current)
    setStatus('REQUESTING')
    try {
      const rtc = getWebRtc()
      const { data } = await apiClient.get<{ data: { iceServers: { urls: string | string[]; username?: string; credential?: string }[] } }>('/webrtc/configuration', { timeout: 8_000 })
      if (current !== generation.current) return
      const peer = new rtc.RTCPeerConnection({ iceServers: data.data.iceServers })
      peerRef.current = peer
      let receiving = false
      let checkingStats = false
      // A negotiated track can exist before any video arrives. Only show "live"
      // once a frame has actually been decoded, including on the native receiver.
      statsRef.current = setInterval(() => {
        if (checkingStats || peerRef.current !== peer) return
        checkingStats = true
        void peer.getStats().then((stats: Map<string, { type: string; kind?: string; mediaType?: string; framesDecoded?: number }>) => {
          if (peerRef.current !== peer) return
          const hasVideo = [...stats.values()].some(report => report.type === 'inbound-rtp' &&
            (report.kind === 'video' || report.mediaType === 'video') && (report.framesDecoded ?? 0) > 0)
          if (!hasVideo || peer.connectionState !== 'connected') return
          receiving = true
          if (timerRef.current) clearTimeout(timerRef.current)
          timerRef.current = null
          setStatus('CONNECTED')
        }).catch(() => undefined).finally(() => { checkingStats = false })
      }, 1_000)
      peer.addEventListener('track', event => {
        if (peerRef.current !== peer || !event.track) return
        const remote = event.streams[0] ?? new rtc.MediaStream([event.track])
        // Match the web viewer: this is a silent video monitor.
        remote.getAudioTracks().forEach(track => { track.enabled = false })
        setStream(remote)
      })
      peer.addEventListener('icecandidate', event => {
        if (peerRef.current === peer && event.candidate && sessionRef.current) {
          socket.emit('live:teacher_candidate', { sessionId: sessionRef.current, candidate: event.candidate.toJSON() })
        }
      })
      peer.addEventListener('connectionstatechange', () => {
        if (peerRef.current !== peer) return
        if (['failed', 'closed'].includes(peer.connectionState)) {
          fail('Không kết nối được camera/màn hình qua mạng. Vui lòng mở lại luồng trực tiếp.')
        } else if (peer.connectionState === 'disconnected') {
          receiving = false
          setStatus('CONNECTING')
          if (!timerRef.current) timerRef.current = setTimeout(() => {
            if (peerRef.current === peer) fail('Luồng trực tiếp bị mất kết nối. Vui lòng mở lại.')
          }, 20_000)
        }
      })
      const session = await request<{ id: string }>(socket,
        streamType === 'SCREEN' ? 'live:request_screen' : 'live:request_camera', { attemptId: student.attemptId })
      if (current !== generation.current) {
        void endProctoringLive(session.id).catch(() => undefined)
        return
      }
      sessionRef.current = session.id
      if (!receiving) timerRef.current = setTimeout(() => {
        if (current === generation.current) fail('Không nhận được hình ảnh trong 20 giây. Kiểm tra kết nối của sinh viên rồi thử lại.')
      }, 20_000)
      keepAliveRef.current = setInterval(() => {
        void request(socket, 'live:keepalive', { sessionId: session.id }).catch(() => {
          if (current === generation.current) fail('Phiên xem trực tiếp đã ngắt. Vui lòng mở lại.')
        })
      }, 60_000)
      const offer = pendingOffer.current
      pendingOffer.current = null
      if (offer?.id === session.id) await handleOffer(offer)
    } catch (reason) {
      if (current === generation.current) fail(reason instanceof Error ? reason.message : 'Không thể mở luồng trực tiếp.')
      if (aliveRef.current) void loadStudents()
    }
  }

  return { students, studentsLoading, studentsError, realtime, selection, status, stream, error, start, stop, reload }
}
