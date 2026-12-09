import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { Camera, ImagePlus, MessageCircle, Send, X } from 'lucide-react'
import { toast } from 'sonner'
import {
  getStudentProctorMessages,
  getStudentProctorUnreadCount,
  sendStudentProctorMessage,
  type ProctorChatMessage,
} from '../../../../api/proctor-chat.api'
import { getApiErrorMessage } from '../../../../api/errors'
import { getSocket } from '../../../../api/socket'
import ProctorChatAttachmentImage from '../../../../components/common/ProctorChatAttachmentImage'
import { getActiveExamScreenShareStream } from '../../hooks/take-exam/useExamScreenShare'

const QUICK_REPORTS = [
  'Mạng vừa bị rớt, xin giám thị xem xét gia hạn thời gian.',
  'Câu hỏi / hình ảnh bị lỗi hiển thị.',
  'Camera hoặc chia sẻ màn hình gặp sự cố.',
]

const BUTTON_SIZE = 52
const EDGE_MARGIN = 16
const CHAT_WIDTH = 370
const CHAT_HEIGHT = 470
const STORAGE_POS_KEY = 'soes_student_chat_btn_pos'

interface Point {
  x: number
  y: number
}

function clampPosition(x: number, y: number): Point {
  const maxX = Math.max(EDGE_MARGIN, window.innerWidth - BUTTON_SIZE - EDGE_MARGIN)
  const maxY = Math.max(EDGE_MARGIN, window.innerHeight - BUTTON_SIZE - EDGE_MARGIN)
  return {
    x: Math.min(Math.max(EDGE_MARGIN, x), maxX),
    y: Math.min(Math.max(EDGE_MARGIN, y), maxY),
  }
}

function getInitialPosition(): Point {
  if (typeof window === 'undefined') return { x: 24, y: 24 }
  try {
    const saved = localStorage.getItem(STORAGE_POS_KEY)
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<Point>
      if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
        return clampPosition(parsed.x, parsed.y)
      }
    }
  } catch {
    // Ignore storage errors
  }
  return clampPosition(window.innerWidth - BUTTON_SIZE - 20, window.innerHeight - BUTTON_SIZE - 20)
}

async function captureFrameFromScreenShare(): Promise<File | null> {
  const stream = getActiveExamScreenShareStream()
  const track = stream?.getVideoTracks().find((item) => item.readyState === 'live')
  if (!stream || !track) return null

  const video = document.createElement('video')
  video.srcObject = stream
  video.muted = true
  video.playsInline = true
  await video.play()
  await new Promise((resolve) => window.setTimeout(resolve, 60))

  const width = video.videoWidth || 1280
  const height = video.videoHeight || 720
  const maxWidth = 1280
  const scale = width > maxWidth ? maxWidth / width : 1
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
  video.pause()
  video.srcObject = null

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82))
  if (!blob) return null
  return new File([blob], `screen-error-${Date.now()}.jpg`, { type: 'image/jpeg' })
}

export default function StudentProctorChatWidget({
  scheduleId,
  attemptId,
  inExamRoom = false,
  readOnly = false,
  readOnlyMessage = 'Ca thi đã kết thúc — bạn chỉ có thể xem lại lịch sử trao đổi.',
}: {
  scheduleId: string
  attemptId?: string | null
  inExamRoom?: boolean
  readOnly?: boolean
  readOnlyMessage?: string
}) {
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState<Point>(getInitialPosition)
  const [dragging, setDragging] = useState(false)
  const [messages, setMessages] = useState<ProctorChatMessage[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [sending, setSending] = useState(false)
  const [capturing, setCapturing] = useState(false)
  const [content, setContent] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const listEndRef = useRef<HTMLDivElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const openRef = useRef(open)
  const dragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    originX: number
    originY: number
    moved: boolean
  } | null>(null)

  const selectedPreview = useMemo(
    () => (selectedFile ? URL.createObjectURL(selectedFile) : null),
    [selectedFile],
  )

  useEffect(() => {
    openRef.current = open
  }, [open])

  useEffect(() => {
    return () => {
      if (selectedPreview) URL.revokeObjectURL(selectedPreview)
    }
  }, [selectedPreview])

  useEffect(() => {
    const handleResize = () => {
      setPosition((current) => clampPosition(current.x, current.y))
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  const loadMessages = useCallback(async () => {
    if (!scheduleId) return
    setLoading(true)
    try {
      const items = await getStudentProctorMessages(scheduleId)
      setMessages(items)
      setUnreadCount(0)
    } catch {
      toast.error('Không tải được tin nhắn hỗ trợ.')
    } finally {
      setLoading(false)
    }
  }, [scheduleId])

  useEffect(() => {
    if (!scheduleId) return
    void getStudentProctorUnreadCount(scheduleId)
      .then(setUnreadCount)
      .catch(() => undefined)
  }, [scheduleId])

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages.length, open])

  useEffect(() => {
    if (!scheduleId) return
    const socket = getSocket()
    const handleIncoming = (incoming: ProctorChatMessage) => {
      if (incoming.scheduleId !== scheduleId) return
      setMessages((current) =>
        current.some((item) => item.id === incoming.id) ? current : [...current, incoming],
      )
      if (incoming.senderRole === 'PROCTOR') {
        if (openRef.current) {
          void getStudentProctorMessages(scheduleId).then(setMessages).catch(() => undefined)
        } else {
          setUnreadCount((count) => count + 1)
          toast.info(`Giám thị ${incoming.senderName} đã nhắn tin`, {
            description: incoming.content,
            duration: 6000,
          })
        }
      }
    }

    socket.on('proctor:chat:message', handleIncoming)
    return () => {
      socket.off('proctor:chat:message', handleIncoming)
    }
  }, [scheduleId])

  const handlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: position.x,
      originY: position.y,
      moved: false,
    }
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    if (!drag.moved && Math.hypot(dx, dy) > 6) {
      drag.moved = true
      setDragging(true)
    }
    if (drag.moved) {
      setPosition(clampPosition(drag.originX + dx, drag.originY + dy))
    }
  }

  const handlePointerUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    const wasMoved = drag.moved
    dragRef.current = null
    setDragging(false)

    if (wasMoved) {
      const finalPos = clampPosition(
        drag.originX + (event.clientX - drag.startX),
        drag.originY + (event.clientY - drag.startY),
      )
      setPosition(finalPos)
      try {
        localStorage.setItem(STORAGE_POS_KEY, JSON.stringify(finalPos))
      } catch {
        // Ignore storage errors
      }
      return
    }

    setOpen((prev) => {
      const next = !prev
      if (next) void loadMessages()
      return next
    })
  }

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (file.size > 4 * 1024 * 1024) {
      toast.error('Ảnh đính kèm tối đa 4MB.')
      return
    }
    setSelectedFile(file)
  }

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    if (readOnly) return
    const items = Array.from(event.clipboardData?.items ?? [])
    const imageItem = items.find((item) => item.type.startsWith('image/'))
    if (!imageItem) return
    const pastedFile = imageItem.getAsFile()
    if (!pastedFile) return
    event.preventDefault()
    if (pastedFile.size > 4 * 1024 * 1024) {
      toast.error('Ảnh dán từ clipboard tối đa 4MB.')
      return
    }
    const ext = pastedFile.type === 'image/png' ? 'png' : pastedFile.type === 'image/webp' ? 'webp' : 'jpg'
    setSelectedFile(new File([pastedFile], `screenshot-${Date.now()}.${ext}`, { type: pastedFile.type || 'image/png' }))
    toast.success('Đã dán ảnh từ clipboard.')
  }

  const handleCaptureScreen = async () => {
    setCapturing(true)
    try {
      const captured = await captureFrameFromScreenShare()
      if (!captured) {
        toast.info('Chưa có luồng chia sẻ màn hình đang hoạt động. Bạn có thể mô tả lỗi trực tiếp qua tin nhắn.')
        return
      }
      setSelectedFile(captured)
      toast.success('Đã chụp ảnh màn hình lỗi hiện tại.')
    } catch {
      toast.error('Không thể chụp màn hình lúc này.')
    } finally {
      setCapturing(false)
    }
  }

  const handleSend = async (event?: FormEvent, quickText?: string) => {
    event?.preventDefault()
    const text = (quickText ?? content).trim()
    if (!text && !selectedFile) return

    setSending(true)
    try {
      const created = await sendStudentProctorMessage(scheduleId, {
        content: text,
        attemptId,
        imageFile: selectedFile,
      })
      setMessages((current) =>
        current.some((item) => item.id === created.id) ? current : [...current, created],
      )
      if (!quickText) setContent('')
      setSelectedFile(null)
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể gửi tin nhắn lúc này.'))
    } finally {
      setSending(false)
    }
  }

  if (!scheduleId) return null

  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1280
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 720
  const panelWidth = Math.min(CHAT_WIDTH, viewportW - EDGE_MARGIN * 2)
  const panelHeight = Math.min(CHAT_HEIGHT, viewportH - BUTTON_SIZE - EDGE_MARGIN * 3)
  const panelLeft = Math.min(
    Math.max(EDGE_MARGIN, position.x + BUTTON_SIZE - panelWidth),
    viewportW - panelWidth - EDGE_MARGIN,
  )
  const openAbove = position.y > panelHeight + EDGE_MARGIN * 2
  const panelTop = openAbove
    ? Math.max(EDGE_MARGIN, position.y - panelHeight - 12)
    : Math.min(viewportH - panelHeight - EDGE_MARGIN, position.y + BUTTON_SIZE + 12)

  return (
    <>
      {open && (
        <section
          aria-label="Hỗ trợ giám thị"
          style={{
            left: `${panelLeft}px`,
            top: `${panelTop}px`,
            width: `${panelWidth}px`,
            height: `${panelHeight}px`,
          }}
          className="fixed z-50 flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/15"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-3 text-white">
            <div className="min-w-0">
              <p className="text-sm font-bold leading-tight">Hỗ trợ từ giám thị</p>
              <p className="mt-0.5 truncate text-[11px] text-blue-100">
                Tin nhắn gửi riêng tới các giám thị ca thi
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Đóng hộp chat"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-white/90 hover:bg-white/15 cursor-pointer"
            >
              <X size={17} />
            </button>
          </div>

          {/* Quick report chips */}
          {!readOnly && (
            <div className="flex gap-1.5 overflow-x-auto border-b border-slate-100 bg-slate-50 px-3 py-2">
              {QUICK_REPORTS.map((label) => (
                <button
                  key={label}
                  type="button"
                  disabled={sending}
                  onClick={() => void handleSend(undefined, label)}
                  className="shrink-0 rounded-full border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50 cursor-pointer"
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto px-3.5 py-3 bg-slate-50/40">
            {loading && messages.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400">Đang tải hội thoại...</p>
            ) : messages.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-white p-4 text-center text-xs text-slate-500">
                Nếu gặp lỗi đề thi, mất mạng hoặc sự cố kỹ thuật, hãy chọn nhanh phía trên hoặc nhắn tin cho giám thị tại đây.
              </div>
            ) : (
              messages.map((msg) => {
                const isMine = msg.senderRole === 'STUDENT'
                return (
                  <div key={msg.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                    <span className="mb-0.5 px-1 text-[10px] font-medium text-slate-400">
                      {isMine ? 'Bạn' : `Giám thị · ${msg.senderName}`} ·{' '}
                      {new Date(msg.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed shadow-2xs ${
                        isMine
                          ? 'rounded-tr-sm bg-blue-600 text-white'
                          : 'rounded-tl-sm border border-slate-200 bg-white text-slate-800'
                      }`}
                    >
                      <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                      {msg.attachmentUrl && <ProctorChatAttachmentImage attachmentUrl={msg.attachmentUrl} />}
                    </div>
                  </div>
                )
              })
            )}
            <div ref={listEndRef} />
          </div>

          {readOnly ? (
            <div className="border-t border-slate-200 bg-slate-50 px-3.5 py-3 text-center text-[11px] font-medium text-slate-500">
              {readOnlyMessage}
            </div>
          ) : (
            <>
              {/* Selected image preview */}
              {selectedPreview && (
                <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-blue-50/60 px-3 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <img src={selectedPreview} alt="Ảnh sắp gửi" className="h-10 w-14 rounded-md object-cover border border-blue-200" />
                    <span className="truncate text-[11px] font-medium text-slate-700">{selectedFile?.name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedFile(null)}
                    className="rounded-md p-1 text-slate-400 hover:bg-white hover:text-slate-700 cursor-pointer"
                    aria-label="Xóa ảnh đính kèm"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              {/* Composer */}
              <form onSubmit={(e) => void handleSend(e)} className="flex items-center gap-1.5 border-t border-slate-200 bg-white p-2.5">
                {inExamRoom ? (
                  <button
                    type="button"
                    disabled={capturing || sending}
                    onClick={() => void handleCaptureScreen()}
                    title="Chụp ảnh màn hình lỗi hiện tại (không rời toàn màn hình)"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:bg-blue-50 hover:text-blue-600 disabled:opacity-50 cursor-pointer"
                  >
                    <Camera size={16} />
                  </button>
                ) : (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={handleFileChange}
                    />
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => fileInputRef.current?.click()}
                      title="Đính kèm ảnh chụp lỗi (PNG/JPG/WebP, tối đa 4MB)"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:bg-blue-50 hover:text-blue-600 disabled:opacity-50 cursor-pointer"
                    >
                      <ImagePlus size={16} />
                    </button>
                  </>
                )}

                <input
                  type="text"
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  onPaste={handlePaste}
                  placeholder={inExamRoom ? 'Nhắn báo lỗi cho giám thị...' : 'Nhắn báo lỗi hoặc Ctrl+V dán ảnh...'}
                  maxLength={1000}
                  className="h-9 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={sending || (!content.trim() && !selectedFile)}
                  aria-label="Gửi tin nhắn"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white hover:bg-blue-700 disabled:bg-blue-300 cursor-pointer"
                >
                  <Send size={15} />
                </button>
              </form>
            </>
          )}
        </section>
      )}

      {/* Draggable icon-only floating button */}
      <button
        type="button"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        title="Nhắn giám thị (kéo để di chuyển)"
        aria-label="Nhắn giám thị"
        style={{
          left: `${position.x}px`,
          top: `${position.y}px`,
          width: `${BUTTON_SIZE}px`,
          height: `${BUTTON_SIZE}px`,
          touchAction: 'none',
        }}
        className={`fixed z-50 flex items-center justify-center rounded-full bg-blue-600 text-white shadow-lg shadow-blue-600/35 ring-2 ring-white transition-transform hover:bg-blue-700 ${
          dragging ? 'scale-105 cursor-grabbing' : 'cursor-grab active:scale-95'
        }`}
      >
        <MessageCircle size={22} />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[11px] font-bold text-white ring-2 ring-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>
    </>
  )
}
