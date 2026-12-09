import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ClipboardEvent, type FormEvent } from 'react'
import { ClockPlus, ImagePlus, MessageCircle, Send, ShieldCheck, Users, X } from 'lucide-react'
import { toast } from 'sonner'
import {
  getProctorStudentMessages,
  sendProctorMessage,
  type ProctorChatMessage,
} from '../../../../api/proctor-chat.api'
import { getApiErrorMessage } from '../../../../api/errors'
import { getSocket } from '../../../../api/socket'
import ProctorChatAttachmentImage from '../../../../components/common/ProctorChatAttachmentImage'

const PROCTOR_QUICK_REPLIES = [
  'Đã nhận báo cáo, giám thị đang kiểm tra cho bạn.',
  'Đã gia hạn thêm thời gian làm bài cho bạn.',
  'Bạn hãy tải lại trang (F5) và vào lại ca thi nhé.',
]

export interface ProctorChatTarget {
  studentId: string
  studentCode: string
  studentName: string
  attemptId?: string | null
  canExtendTime?: boolean
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'SV'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase()
}

export default function ProctorChatDrawer({
  scheduleId,
  target,
  readOnly = false,
  onClose,
  onMessagesRead,
  onExtendTime,
}: {
  scheduleId: string
  target: ProctorChatTarget | null
  readOnly?: boolean
  onClose: () => void
  onMessagesRead?: (studentId: string) => void
  onExtendTime?: () => void
}) {
  const [messages, setMessages] = useState<ProctorChatMessage[]>([])
  const [loadedTargetKey, setLoadedTargetKey] = useState('')
  const [sending, setSending] = useState(false)
  const [content, setContent] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const listEndRef = useRef<HTMLDivElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const selectedPreview = useMemo(
    () => (selectedFile ? URL.createObjectURL(selectedFile) : null),
    [selectedFile],
  )

  useEffect(() => {
    return () => {
      if (selectedPreview) URL.revokeObjectURL(selectedPreview)
    }
  }, [selectedPreview])

  const targetKey = target ? `${scheduleId}:${target.studentId}` : ''
  const loading = Boolean(targetKey) && loadedTargetKey !== targetKey

  useEffect(() => {
    if (!scheduleId || !target) return
    let active = true
    const currentKey = `${scheduleId}:${target.studentId}`
    void getProctorStudentMessages(scheduleId, target.studentId)
      .then((items) => {
        if (!active) return
        setMessages(items)
        setLoadedTargetKey(currentKey)
        onMessagesRead?.(target.studentId)
      })
      .catch(() => {
        if (!active) return
        setLoadedTargetKey(currentKey)
        toast.error('Không tải được lịch sử trao đổi với sinh viên.')
      })
    return () => {
      active = false
    }
  }, [scheduleId, target, onMessagesRead])

  useEffect(() => {
    if (target) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages.length, target])

  useEffect(() => {
    if (!scheduleId || !target) return
    const socket = getSocket()
    const handleIncoming = (incoming: ProctorChatMessage) => {
      if (incoming.scheduleId !== scheduleId || incoming.studentId !== target.studentId) return
      setMessages((current) =>
        current.some((item) => item.id === incoming.id) ? current : [...current, incoming],
      )
      if (incoming.senderRole === 'STUDENT') {
        void getProctorStudentMessages(scheduleId, target.studentId)
          .then((items) => {
            setMessages(items)
            onMessagesRead?.(target.studentId)
          })
          .catch(() => undefined)
      }
    }

    socket.on('proctor:chat:message', handleIncoming)
    return () => {
      socket.off('proctor:chat:message', handleIncoming)
    }
  }, [scheduleId, target, onMessagesRead])

  if (!target) return null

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

  const handleSend = async (event?: FormEvent, quickText?: string) => {
    event?.preventDefault()
    const text = (quickText ?? content).trim()
    if (!text && !selectedFile) return

    setSending(true)
    try {
      const created = await sendProctorMessage(scheduleId, target.studentId, {
        content: text,
        attemptId: target.attemptId,
        imageFile: selectedFile,
      })
      setMessages((current) =>
        current.some((item) => item.id === created.id) ? current : [...current, created],
      )
      if (!quickText) setContent('')
      setSelectedFile(null)
      onMessagesRead?.(target.studentId)
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể gửi phản hồi cho sinh viên.'))
    } finally {
      setSending(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex justify-end bg-slate-950/35 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Trao đổi với ${target.studentName}`}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-[440px] flex-col overflow-hidden bg-white shadow-2xl sm:rounded-l-2xl border-l border-slate-200/80"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-4 text-white">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20 text-sm font-bold text-white ring-1 ring-white/30">
                {getInitials(target.studentName)}
              </div>
              <div className="min-w-0">
                <h3 className="truncate text-sm font-bold leading-tight text-white">
                  {target.studentName}
                </h3>
                <p className="mt-0.5 text-xs text-blue-100">
                  MSSV: <span className="font-semibold text-white">{target.studentCode}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {target.canExtendTime && onExtendTime && (
                <button
                  type="button"
                  onClick={onExtendTime}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold text-white ring-1 ring-white/25 hover:bg-white/25 transition-colors cursor-pointer"
                >
                  <ClockPlus size={14} /> Gia hạn
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng khung chat"
                className="flex h-8 w-8 items-center justify-center rounded-xl text-white/85 hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          <div className="mt-3 flex items-center gap-1.5 rounded-xl bg-white/12 px-3 py-1.5 text-[11px] text-blue-50">
            <Users size={13} className="shrink-0 text-blue-100" />
            <span>Đồng bộ cho toàn bộ giám thị cùng ca thi để tránh xử lý trùng.</span>
          </div>
        </div>

        {/* Message list */}
        <div className="flex-1 space-y-3.5 overflow-y-auto bg-slate-50 px-4 py-4">
          {loading && messages.length === 0 ? (
            <div className="space-y-3 py-6">
              <div className="h-12 w-3/4 animate-pulse rounded-2xl bg-slate-200/70" />
              <div className="ml-auto h-10 w-2/3 animate-pulse rounded-2xl bg-blue-100/70" />
              <div className="h-14 w-3/5 animate-pulse rounded-2xl bg-slate-200/70" />
            </div>
          ) : messages.length === 0 ? (
            <div className="my-8 flex flex-col items-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-8 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 mb-3">
                <MessageCircle size={22} />
              </span>
              <p className="text-sm font-semibold text-slate-800">Chưa có tin nhắn nào</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Bạn có thể chọn phản hồi nhanh bên dưới hoặc nhắn tin chủ động hỗ trợ sinh viên này.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isProctor = msg.senderRole === 'PROCTOR'
              return (
                <div key={msg.id} className={`flex flex-col ${isProctor ? 'items-end' : 'items-start'}`}>
                  <div className="mb-1 flex items-center gap-1.5 px-1 text-[11px] text-slate-400">
                    {isProctor && <ShieldCheck size={12} className="text-blue-500" />}
                    <span className="font-medium text-slate-500">
                      {isProctor ? msg.senderName : msg.studentName}
                    </span>
                    <span>·</span>
                    <span>
                      {new Date(msg.createdAt).toLocaleTimeString('vi-VN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div
                    className={`max-w-[84%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                      isProctor
                        ? 'rounded-tr-md bg-blue-600 text-white shadow-xs shadow-blue-600/15'
                        : 'rounded-tl-md border border-slate-200/90 bg-white text-slate-800 shadow-2xs'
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
          <div className="border-t border-slate-200 bg-slate-50 px-4 py-3 text-center text-xs font-medium text-slate-500">
            Ca thi đã kết thúc — chế độ xem lại lịch sử trao đổi.
          </div>
        ) : (
          <>
            {/* Quick replies */}
            <div className="border-t border-slate-100 bg-white px-4 pt-2.5 pb-1.5">
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Phản hồi nhanh
              </p>
              <div className="flex flex-wrap gap-1.5">
                {PROCTOR_QUICK_REPLIES.map((reply) => (
                  <button
                    key={reply}
                    type="button"
                    disabled={sending}
                    onClick={() => void handleSend(undefined, reply)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {reply}
                  </button>
                ))}
              </div>
            </div>

            {/* Selected image preview */}
            {selectedPreview && (
              <div className="mx-4 mt-2 flex items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={selectedPreview}
                    alt="Ảnh sắp gửi"
                    className="h-10 w-14 rounded-lg object-cover border border-blue-200"
                  />
                  <span className="truncate text-xs font-medium text-slate-700">{selectedFile?.name}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedFile(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-700 cursor-pointer"
                  aria-label="Xóa ảnh đính kèm"
                >
                  <X size={15} />
                </button>
              </div>
            )}

            {/* Composer */}
            <form onSubmit={(e) => void handleSend(e)} className="bg-white px-4 py-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleFileChange}
              />
              <div className="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 p-1.5 transition-all focus-within:border-blue-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-100">
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => fileInputRef.current?.click()}
                  title="Đính kèm ảnh hướng dẫn"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-blue-50 hover:text-blue-600 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <ImagePlus size={18} />
                </button>
                <input
                  type="text"
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  onPaste={handlePaste}
                  placeholder="Nhập phản hồi hoặc Ctrl+V dán ảnh..."
                  maxLength={1000}
                  className="h-9 flex-1 bg-transparent px-1.5 text-sm text-slate-800 outline-none placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  disabled={sending || (!content.trim() && !selectedFile)}
                  aria-label="Gửi phản hồi"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 transition-colors cursor-pointer"
                >
                  <Send size={15} />
                </button>
              </div>
            </form>
          </>
        )}
      </aside>
    </div>
  )
}
