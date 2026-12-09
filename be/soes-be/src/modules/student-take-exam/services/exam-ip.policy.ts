import { ForbiddenError } from '../../../errors/AppError'
import { matchesAllowedIp, normalizeIpAddress } from '../../../utils/ip-address'

export interface ExamNetworkPolicy {
  locationMode: 'ONLINE' | 'CAMPUS'
  allowedIpRanges: string[]
}

export function requireExamNetwork(policy: ExamNetworkPolicy, ipAddress: string): void {
  if (policy.locationMode === 'CAMPUS' && !matchesAllowedIp(ipAddress, policy.allowedIpRanges)) {
    throw new ForbiddenError('Địa chỉ IP hiện tại không thuộc phạm vi mạng được phép dự thi')
  }
}

export function ipChangeSeverity(policy: ExamNetworkPolicy, ipAddress: string): 'LOW' | 'HIGH' {
  return policy.locationMode === 'CAMPUS' && !matchesAllowedIp(ipAddress, policy.allowedIpRanges) ? 'HIGH' : 'LOW'
}

export function hasIpChanged(previous: string, current: string): boolean {
  const oldIp = normalizeIpAddress(previous)
  const newIp = normalizeIpAddress(current)
  return oldIp !== null && newIp !== null && oldIp !== newIp
}
