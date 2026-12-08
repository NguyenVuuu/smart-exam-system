import { Router } from 'express'
import { authenticate, requireRoles } from '../auth'
import { asyncHandler } from '../../middlewares/asyncHandler'
import { configuration } from './webrtc.controller'

const router = Router()
router.get('/configuration', authenticate,
  requireRoles('STUDENT', 'TEACHER', 'DEPARTMENT_HEAD', 'ADMIN', 'EDUCATION_OFFICER'),
  asyncHandler(configuration))
export default router
