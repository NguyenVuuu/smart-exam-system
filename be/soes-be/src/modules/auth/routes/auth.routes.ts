import { Router } from 'express'
import { authenticate } from '../middlewares/authenticate'
import * as authController from '../controllers/auth.controller'

const router = Router()

router.post('/login', authController.login)
router.post('/forgot-password', authController.forgotPassword)
router.post('/verify-reset-code', authController.verifyResetCode)
router.post('/reset-password', authController.resetPassword)
router.post('/select-role', authController.selectRole)
router.post('/request-role-switch', authenticate, authController.requestRoleSwitch)
router.post('/refresh-token', authController.refreshToken)
router.post('/logout', authController.logout)
router.get('/me', authenticate, authController.getMe)
router.patch('/me', authenticate, authController.updateMe)
router.patch('/me/password', authenticate, authController.changePassword)

export default router
