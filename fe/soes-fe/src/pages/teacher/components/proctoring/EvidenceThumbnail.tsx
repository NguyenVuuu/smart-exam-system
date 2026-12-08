import { useEvidenceImageSource } from '../../hooks/useEvidenceImageSource'

export default function EvidenceThumbnail({ imageUrl }: { imageUrl: string }) {
  const { source, failed, markFailed } = useEvidenceImageSource(imageUrl)
  if (failed) return <span role="img" aria-label="Không tải được ảnh bằng chứng" className="flex h-full items-center justify-center px-1 text-[10px] text-slate-500">Không tải được ảnh</span>
  return source ? <img src={source} alt="Vi phạm" onError={markFailed} className="h-full w-full object-cover" />
    : <span role="status" className="flex h-full items-center justify-center text-[10px] text-slate-500">Đang tải ảnh...</span>
}
