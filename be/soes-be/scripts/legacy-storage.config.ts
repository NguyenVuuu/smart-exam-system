import { createClient } from '@supabase/supabase-js'

export const minioConfig = {
  get endPoint() { return process.env.MINIO_ENDPOINT || 'localhost' },
  get port() { return Number(process.env.MINIO_PORT || 9000) },
  get useSSL() { return process.env.MINIO_USE_SSL === 'true' },
  get accessKey() { return process.env.MINIO_ACCESS_KEY || '' },
  get secretKey() { return process.env.MINIO_SECRET_KEY || '' },
  get evidenceBucket() { return process.env.MINIO_EVIDENCE_BUCKET || 'soes-evidence' },
}

let client: ReturnType<typeof createClient> | undefined
export function requireSupabase() {
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('Legacy Supabase migration credentials are missing')
  return client ??= createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}
