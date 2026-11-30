import { Router } from 'express'
import { asyncHandler } from '../../middlewares/asyncHandler'
import { presentationAsset } from './storage.controller'

const router = Router()
router.get('/assets/:category/*key', asyncHandler(presentationAsset))
router.get('/legacy-assets/:category/*key', asyncHandler(presentationAsset))
export default router
