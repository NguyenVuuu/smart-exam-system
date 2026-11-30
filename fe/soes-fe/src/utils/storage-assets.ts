const apiBase = (import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api').replace(/\/$/, '')

export function resolveStorageAssetUrls(content: string) {
  return content
    .replace(/https?:\/\/[^/\s"'<>]+\.supabase\.co\/storage\/v1\/object\/public\/([^/\s"'<>]+)\/([^\s"'<>?]+)/g,
      (_url, bucket: string, key: string) => `${apiBase}/storage/legacy-assets/${bucket}/${key}`)
    .replace(/https?:\/\/[^/\s"'<>]+\/api\/storage\/((?:legacy-)?assets\/[^\s"'<>]+)/g,
      (_url, path: string) => `${apiBase}/storage/${path}`)
}
