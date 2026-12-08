import React, { useState } from 'react'
import { FileText, Loader2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import ConfirmDialog from '../../../../components/common/ConfirmDialog'
import { getApiErrorMessage } from '../../../../api/errors'
import { deleteAiUploadedFile } from '../../api/teacher-questions.api'
import type { AiSourceFileDto } from '../../types/teacher-question-api.types'

const formatFileSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`

interface AiRecentUploadedFilesProps {
  subjectId: string
  files: AiSourceFileDto[]
  loading: boolean
  selectedPaths: string[]
  onToggle: (storagePath: string, checked: boolean) => void
  onRemoved: (storagePath: string) => void
  disabled?: boolean
}

export const AiRecentUploadedFiles: React.FC<AiRecentUploadedFilesProps> = ({
  files,
  subjectId,
  loading,
  selectedPaths,
  onToggle,
  onRemoved,
  disabled = false,
}) => {
  const [fileToRemove, setFileToRemove] = useState<AiSourceFileDto | null>(null)
  const [deleting, setDeleting] = useState(false)
  const removeFile = async () => {
    if (!fileToRemove || deleting || disabled) return
    setDeleting(true)
    try {
      await deleteAiUploadedFile(subjectId, fileToRemove.storagePath)
      onRemoved(fileToRemove.storagePath)
      setFileToRemove(null)
      toast.success('Đã xóa file.')
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Không thể xóa file. Vui lòng thử lại.'))
    } finally {
      setDeleting(false)
    }
  }
  if (!loading && files.length === 0) return null

  return (
    <div className="space-y-2 pt-1">
      <label className="text-xs font-bold text-gray-900">File đã tải lên gần đây</label>
      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-gray-200 p-4 text-xs text-gray-500">
          <Loader2 size={14} className="animate-spin" />
          Đang tải file gần đây...
        </div>
      ) : (
        <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
          {files.map((file) => {
            const checked = selectedPaths.includes(file.storagePath)
            return (
              <div
                key={file.storagePath}
                className={`flex items-center gap-3 rounded-xl border p-2.5 transition-colors ${
                  checked ? 'border-blue-200 bg-blue-50' : 'border-gray-200 bg-white hover:bg-gray-50'
                }`}
              >
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled || deleting}
                    onChange={(event) => onToggle(file.storagePath, event.target.checked)}
                    className="rounded text-blue-600 focus:ring-blue-500"
                  />
                  <FileText size={15} className="shrink-0 text-blue-600" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold text-gray-900">{file.fileName}</span>
                    <span className="block truncate text-[11px] text-gray-400">
                      {formatFileSize(file.fileSize)} - {file.contentType}
                    </span>
                  </span>
                </label>
                <button type="button" title={`Xóa ${file.fileName}`} aria-label={`Xóa ${file.fileName}`}
                  disabled={disabled || deleting} onClick={() => setFileToRemove(file)}
                  className="shrink-0 rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40">
                  <Trash2 size={15} />
                </button>
              </div>
            )
          })}
        </div>
      )}
      <ConfirmDialog open={Boolean(fileToRemove)} title="Xóa file nguồn AI?"
        description={<>File “{fileToRemove?.fileName}” sẽ bị xóa vĩnh viễn. Câu hỏi đã tạo và lịch sử vẫn được giữ lại.</>}
        confirmLabel="Xóa file" tone="danger" pending={deleting}
        onClose={() => setFileToRemove(null)} onConfirm={() => { void removeFile() }} />
    </div>
  )
}
