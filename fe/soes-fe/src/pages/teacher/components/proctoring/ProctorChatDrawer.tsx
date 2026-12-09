import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { ClockPlus, ImagePlus, MessageCircle, Send, X } from 'lucide-react'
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
  'Bạn hãy tải lại trang và vào lại ca thi nhé.',
]

export interface ProctorChatTarget {
  studentId: string
  studentCode: string
  studentName: string
  attemptId?: string | null
  canExtendTime?: boolean
}

export default function ProctorChatDrawer({
  scheduleId,
  target,
  onClose,
  onMessagesRead,
  onExtendTime,
}: {
  scheduleId: string
  target: ProctorChatTarget | null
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
      className="fixed inset-0 z-[100] flex justify-end bg-slate-900/40 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Trao đổi với ${target.studentName}`}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl border-l border-slate-200"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <MessageCircle size={18} />
            </span>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-bold text-slate-900">{target.studentName}</h3>
              <p className="text-xs font-medium text-blue-600">MSSV: {target.studentCode}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {target.canExtendTime && onExtendTime && (
              <button
                type="button"
                onClick={onExtendTime}
                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
              >
                <ClockPlus size={14} /> Gia hạn
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng khung chat"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Info strip */}
        <div className="border-b border-slate-100 bg-blue-50/50 px-4 py-2 text-[11px] text-slate-600">
          Các giám thị cùng ca thi đều thấy chung hội thoại này để phối hợp hỗ trợ và tránh xử lý trùng lặp.
        </div>

        {/* Quick replies */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-slate-100 bg-white px-3 py-2">
          {PROCTOR_QUICK_REPLIES.map((reply) => (
            <button
              key={reply}
              type="button"
              disabled={sending}
              onClick={() => void handleSend(undefined, reply)}
              className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50 cursor-pointer"
            >
              {reply}
            </button>
          ))}
        </div>

        {/* Message list */}
        <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/50 px-4 py-3.5">
          {loading && messages.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-400">Đang tải lịch sử trao đổi...</p>
          ) : messages.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-white p-5 text-center text-xs text-slate-500">
              Chưa có tin nhắn nào với sinh viên này. Bạn có thể chủ động nhắn hỗ trợ bên dưới.
            </div>
          ) : (
            messages.map((msg) => {
              const isProctor = msg.senderRole === 'PROCTOR'
              return (
                <div key={msg.id} className={`flex flex-col ${isProctor ? 'items-end' : 'items-start'}`}>
                  <span className="mb-0.5 px-1 text-[10px] font-medium text-slate-400">
                    {isProctor ? `Giám thị · ${msg.senderName}` : msg.studentName} ·{' '}
                    {new Date(msg.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed shadow-2xs ${
                      isProctor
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

        {/* Preview */}
        {selectedPreview && (
          <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-blue-50/60 px-3.5 py-2">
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
        <form onSubmit={(e) => void handleSend(e)} className="flex items-center gap-2 border-t border-slate-200 bg-white p-3">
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
            title="Đính kèm ảnh hướng dẫn"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:bg-blue-50 hover:text-blue-600 disabled:opacity-50 cursor-pointer"
          >
            <ImagePlus size={17} />
          </button>
          <input
            type="text"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Nhập phản hồi cho sinh viên..."
            maxLength={1000}
            className="h-10 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
          />
          <button
            type="submit"
            disabled={sending || (!content.trim() && !selectedFile)}
            aria-label="Gửi phản hồi"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white hover:bg-blue-700 disabled:bg-blue-300 cursor-pointer"
          >
            <Send size={15} />
          </button>
        </form>
      </aside>
    </div>
  )
}
