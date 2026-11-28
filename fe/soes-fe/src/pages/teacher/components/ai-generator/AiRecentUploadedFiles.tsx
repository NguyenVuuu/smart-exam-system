import React from 'react'
import { FileText, Loader2 } from 'lucide-react'
import type { AiSourceFileDto } from '../../types/teacher-question-api.types'

const formatFileSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`

interface AiRecentUploadedFilesProps {
  files: AiSourceFileDto[]
  loading: boolean
  selectedPaths: string[]
  onToggle: (storagePath: string, checked: boolean) => void
}

export const AiRecentUploadedFiles: React.FC<AiRecentUploadedFilesProps> = ({
  files,
  loading,
  selectedPaths,
  onToggle,
}) => {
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
              <label
                key={file.storagePath}
                className={`flex cursor-pointer items-center gap-3 rounded-xl border p-2.5 transition-colors ${
                  checked ? 'border-blue-200 bg-blue-50' : 'border-gray-200 bg-white hover:bg-gray-50'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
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
            )
          })}
        </div>
      )}
    </div>
  )
}
