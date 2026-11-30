import { s3Config, storageBuckets } from '../../config/storage'
import { NotFoundError } from '../../errors/AppError'
import { getS3Object } from '../../lib/s3'
import { fileObjectKey } from '../../services/storage.service'

export async function getPresentationAsset(category: string, key: string, legacy = false) {
  const legacyImages = process.env.SUPABASE_QUESTION_IMAGE_BUCKET || 'question-images'
  const legacyAssets = process.env.SUPABASE_SYSTEM_ASSET_BUCKET || legacyImages
  const mapped = legacy
    ? category === legacyAssets && key.startsWith('branding/') ? storageBuckets.systemAssets
      : category === legacyImages ? storageBuckets.questionImages : ''
    : category
  if (mapped !== storageBuckets.questionImages && mapped !== storageBuckets.systemAssets) {
    throw new NotFoundError('Asset not found')
  }
  const object = await getS3Object(s3Config.filesBucket, fileObjectKey(mapped, key))
  if (!/^image\/(?:png|jpeg|webp|gif)$/.test(object.contentType)) {
    object.stream.destroy()
    throw new NotFoundError('Presentation image not found')
  }
  return object
}
