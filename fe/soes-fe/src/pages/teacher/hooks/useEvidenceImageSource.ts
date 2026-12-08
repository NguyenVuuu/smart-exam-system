import { useEffect, useState } from 'react'
import { apiClient } from '../../../api/axios'
import { protectedEvidencePath } from '../../../api/evidence'

export function useEvidenceImageSource(imageUrl: string) {
  const path = protectedEvidencePath(imageUrl)
  const [loaded, setLoaded] = useState<{ url: string; source: string } | null>(null)
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    let objectUrl: string | null = null
    void apiClient.get<Blob>(path, { responseType: 'blob', signal: controller.signal }).then(({ data }) => {
      if (controller.signal.aborted) return
      if (!data.type.startsWith('image/')) throw new Error('Invalid evidence image')
      objectUrl = URL.createObjectURL(data)
      setLoaded({ url: imageUrl, source: objectUrl })
    }).catch(() => { if (!controller.signal.aborted) setFailedUrl(imageUrl) })
    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [imageUrl, path])
  return {
    source: path ? (loaded?.url === imageUrl ? loaded.source : null) : imageUrl,
    failed: failedUrl === imageUrl,
    markFailed: () => setFailedUrl(imageUrl),
  }
}
