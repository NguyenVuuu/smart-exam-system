import { API_BASE_URL } from '../api/client'

export function resolveStorageAssetUrls(content: string) {
  return content
    .replace(/https?:\/\/[^/\s"'<>]+\.supabase\.co\/storage\/v1\/object\/public\/([^/\s"'<>]+)\/([^\s"'<>?]+)/g,
      (_url, bucket: string, key: string) => `${API_BASE_URL}/storage/legacy-assets/${bucket}/${key}`)
    .replace(/https?:\/\/[^/\s"'<>]+\/api\/storage\/((?:legacy-)?assets\/[^\s"'<>]+)/g,
      (_url, path: string) => `${API_BASE_URL}/storage/${path}`)
}
