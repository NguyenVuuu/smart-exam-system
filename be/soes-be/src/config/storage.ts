export const AI_SOURCE_RETENTION_MS = 30 * 24 * 60 * 60 * 1000

export const storageBuckets = {
  courseMaterials: 'course-materials',
  aiSourceFiles: 'ai-source-files',
  questionImages: 'question-images',
  systemAssets: 'system-assets',
} as const

export const s3Config = {
  get region() { return process.env.AWS_S3_REGION?.trim() || 'ap-northeast-1' },
  get filesBucket() { return process.env.AWS_S3_FILES_BUCKET?.trim() || '' },
  get evidenceBucket() { return process.env.AWS_S3_EVIDENCE_BUCKET?.trim() || '' },
  get publicApiUrl() { return (process.env.PUBLIC_API_URL || `http://localhost:${process.env.PORT || '3000'}`).replace(/\/+$/, '') },
  get urlExpirySeconds() { return 300 },
}
