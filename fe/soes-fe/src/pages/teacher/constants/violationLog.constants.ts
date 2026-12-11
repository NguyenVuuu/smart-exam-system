import type { ViolationRecord } from '../types/teacher-exam.types'

export const violationTypeLabels: Record<ViolationRecord['type'], string> = {
  PHONE_DETECTED: 'Phát hiện điện thoại/máy tính bảng',
  TAB_SWITCH: 'Chuyển tab',
  FULLSCREEN_EXIT: 'Thoát toàn màn hình',
  COPY_PASTE: 'Sao chép/dán',
  RIGHT_CLICK: 'Chuột phải',
  NO_FACE: 'Không thấy mặt',
  MULTIPLE_FACES: 'Nhiều khuôn mặt',
  LOOKING_AWAY: 'Nhìn lệch / liếc mắt khỏi màn hình',
  CAMERA_BLOCKED: 'Camera bị chặn',
  CAMERA_DISCONNECTED: 'Camera mất kết nối',
  CAMERA_PERMISSION_DENIED: 'Mất quyền camera',
  SCREEN_SHARE_STOPPED: 'Dừng chia sẻ màn hình',
  SCREEN_PERMISSION_DENIED: 'Mất quyền màn hình',
  PROCTOR_WEBCAM_CAPTURE: 'Giảng viên chụp webcam',
  PROCTOR_SCREEN_CAPTURE: 'Giảng viên chụp màn hình',
  IP_CHANGED: 'Đổi địa chỉ IP giữa ca thi',
  SHARED_IP: 'Trùng địa chỉ IP với thí sinh khác',
  HEARTBEAT_MISSED: 'Mất kết nối giám sát',
  MULTIPLE_ACTIVE_SESSIONS: 'Nhiều phiên thi hoạt động',
  INACTIVITY: 'Không hoạt động',
}

export function ipWarningDescription(violation: Pick<ViolationRecord, 'type' | 'metadata' | 'note'>): string {
  const metadata = violation.metadata
  if (violation.type === 'IP_CHANGED' && metadata?.oldIp && metadata?.newIp) {
    return `${metadata.oldIp} → ${metadata.newIp}`
  }
  if (violation.type === 'SHARED_IP' && metadata?.ipAddress && metadata?.studentCount) {
    return `${metadata.studentCount} thí sinh cùng IP ${metadata.ipAddress}. Cần kiểm tra thêm.`
  }
  return violation.note ?? violationTypeLabels[violation.type]
}
