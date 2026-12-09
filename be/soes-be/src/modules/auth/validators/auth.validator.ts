import { z } from 'zod'
import { accountRoles } from '../../../utils/jwt'

export const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
})

export const selectRoleSchema = z.object({
  selectionToken: z.string().uuid('Invalid selection token'),
  role: z.enum(accountRoles),
})

export const updateMeSchema = z.object({
  email: z.string().trim().email('Email is invalid').optional().nullable().or(z.literal('')),
  phoneNumber: z.string().trim().max(20, 'Phone number is too long').optional().nullable().or(z.literal('')),
})

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters').max(100),
})

export const forgotPasswordSchema = z.object({
  identifier: z.string().trim().min(1, 'Vui lòng nhập mã đăng nhập hoặc email'),
})

export const verifyResetCodeSchema = z.object({
  identifier: z.string().trim().min(1, 'Vui lòng nhập mã đăng nhập hoặc email'),
  code: z.string().trim().regex(/^\d{6}$/, 'Mã xác thực phải gồm đúng 6 chữ số'),
})

export const resetPasswordSchema = z.object({
  identifier: z.string().trim().min(1, 'Vui lòng nhập mã đăng nhập hoặc email'),
  code: z.string().trim().regex(/^\d{6}$/, 'Mã xác thực phải gồm đúng 6 chữ số'),
  newPassword: z.string().min(6, 'Mật khẩu mới phải có ít nhất 6 ký tự').max(100, 'Mật khẩu quá dài'),
})

export type LoginInput = z.infer<typeof loginSchema>
export type SelectRoleInput = z.infer<typeof selectRoleSchema>
export type UpdateMeInput = z.infer<typeof updateMeSchema>
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>
export type VerifyResetCodeInput = z.infer<typeof verifyResetCodeSchema>
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>
