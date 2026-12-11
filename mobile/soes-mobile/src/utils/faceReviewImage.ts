const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

// Keep protected face images in memory, without creating persistent cache files.
export function faceReviewImageDataUri(data: ArrayBuffer, contentType: string): string {
  const mime = contentType.split(';')[0].trim().toLowerCase()
  if (mime !== 'image/jpeg' && mime !== 'image/png') throw new Error('Unsupported face image')
  const bytes = new Uint8Array(data)
  if (!bytes.length) throw new Error('Empty face image')
  const chunks: string[] = []
  let chunk = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const value = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0)
    chunk += alphabet[(value >>> 18) & 63] + alphabet[(value >>> 12) & 63] +
      (i + 1 < bytes.length ? alphabet[(value >>> 6) & 63] : '=') +
      (i + 2 < bytes.length ? alphabet[value & 63] : '=')
    if (chunk.length >= 8192) { chunks.push(chunk); chunk = '' }
  }
  chunks.push(chunk)
  return `data:${mime};base64,${chunks.join('')}`
}
