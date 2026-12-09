import { useEffect, useState } from 'react'
import { Image as ImageIcon, X } from 'lucide-react'
import { fetchChatAttachmentBlobUrl } from '../../api/proctor-chat.api'

export default function ProctorChatAttachmentImage({
  attachmentUrl,
  alt = 'Ảnh đính kèm sự cố',
}: {
  attachmentUrl: string
  alt?: string
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)

  useEffect(() => {
    let active = true
    let createdUrl: string | null = null
    void fetchChatAttachmentBlobUrl(attachmentUrl)
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url)
          return
        }
        createdUrl = url
        setBlobUrl(url)
      })
      .catch(() => {
        if (active) setFailed(true)
      })

    return () => {
      active = false
      if (createdUrl) URL.revokeObjectURL(createdUrl)
    }
  }, [attachmentUrl])

  if (failed) {
    return (
      <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-500">
        <ImageIcon size={13} />
        <span>Không tải được ảnh đính kèm</span>
      </div>
    )
  }

  if (!blobUrl) {
    return (
      <div className="mt-1.5 h-28 w-44 animate-pulse rounded-lg bg-slate-200/70" />
    )
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setPreviewOpen(true)}
        className="mt-1.5 block overflow-hidden rounded-lg border border-black/10 cursor-pointer hover:opacity-95 transition-opacity"
        title="Bấm để xem ảnh lớn"
      >
        <img
          src={blobUrl}
          alt={alt}
          className="max-h-40 max-w-[220px] object-cover"
        />
      </button>

      {previewOpen && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          onClick={() => setPreviewOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-2xl bg-slate-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewOpen(false)}
              aria-label="Đóng xem ảnh"
              className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-slate-900/80 text-white hover:bg-slate-800 cursor-pointer"
            >
              <X size={18} />
            </button>
            <img src={blobUrl} alt={alt} className="max-h-[85vh] max-w-full object-contain" />
          </div>
        </div>
      )}
    </>
  )
}
