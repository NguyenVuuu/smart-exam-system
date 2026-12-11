import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Image, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { RefreshCw, ShieldCheck, X } from 'lucide-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { getFaceReviewImage } from '../../../api/teacher-face-review.api'
import { useTeacherFaceManualReview } from '../../../hooks/useTeacherFaceManualReview'
import type { FaceReviewImageKind, PendingFaceManualReview } from '../../../types/teacher-face-review.types'
import { FullScreenFormModal, useModalScroll } from '../../ui/FullScreenFormModal'

function ReviewImage({ scheduleId, studentId, kind, label, onOpen }: {
  scheduleId: string
  studentId: string
  kind: FaceReviewImageKind
  label: string
  onOpen: (uri: string, label: string) => void
}) {
  const [result, setResult] = useState<{ uri: string } | { error: true } | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    void getFaceReviewImage(scheduleId, studentId, kind, controller.signal)
      .then(uri => { if (!controller.signal.aborted) setResult({ uri }) })
      .catch(() => { if (!controller.signal.aborted) setResult({ error: true }) })
    return () => controller.abort()
  }, [scheduleId, studentId, kind, attempt])

  return <View style={styles.imageCard}>
    <Text style={styles.imageLabel}>{label}</Text>
    {result && 'uri' in result ? <Pressable accessibilityRole="button" accessibilityLabel={`Xem ảnh lớn: ${label}`} onPress={() => onOpen(result.uri, label)}>
      <Image accessibilityLabel={label} source={{ uri: result.uri }} resizeMode="contain" style={styles.image} onError={() => setResult({ error: true })} />
      <Text style={styles.imageHint}>Bấm để xem ảnh lớn</Text>
    </Pressable> : <View style={styles.imageState}>
      {result ? <>
        <Text style={styles.hint}>Không tải được ảnh. Yêu cầu có thể đã được xử lý hoặc ảnh không còn khả dụng.</Text>
        <Pressable accessibilityRole="button" onPress={() => { setResult(null); setAttempt(value => value + 1) }} style={styles.secondaryButton}>
          <Text style={styles.secondaryText}>Tải lại ảnh</Text>
        </Pressable>
      </> : <><ActivityIndicator color="#2563eb" /><Text style={styles.hint}>Đang tải ảnh...</Text></>}
    </View>}
  </View>
}

function ReviewForm({ scheduleId, request, submitting, actionError, onApprove }: {
  scheduleId: string
  request: PendingFaceManualReview
  submitting: boolean
  actionError: string | null
  onApprove: (reason: string) => Promise<void>
}) {
  const [reason, setReason] = useState('')
  const [expandedImage, setExpandedImage] = useState<{ uri: string; label: string } | null>(null)
  const insets = useSafeAreaInsets()
  const reasonY = useRef(0)
  const { scrollToY } = useModalScroll()
  return <View>
    <Text style={styles.studentName}>{request.studentName}</Text>
    <Text style={styles.hint}>{request.studentCode} · Xác minh tự động thất bại {request.failedAttempts} lần</Text>
    <Text style={styles.notice}>Đối chiếu ảnh và kiểm tra trực tiếp danh tính sinh viên trước khi xác nhận. Lý do và người xác nhận được lưu vào nhật ký.</Text>
    {request.enrollmentImageAvailable
      ? <ReviewImage scheduleId={scheduleId} studentId={request.studentId} kind="enrollment" label="Ảnh đăng ký khuôn mặt" onOpen={(uri, label) => setExpandedImage({ uri, label })} />
      : <Text style={styles.missingImage}>Chưa có ảnh đăng ký (hồ sơ được tạo trước khi bật lưu ảnh).</Text>}
    {request.latestFailedImageAt
      ? <ReviewImage key={request.latestFailedImageAt} scheduleId={scheduleId} studentId={request.studentId} kind="latest-failed" label="Ảnh quét thất bại gần nhất" onOpen={(uri, label) => setExpandedImage({ uri, label })} />
      : <Text style={styles.missingImage}>Phiên quét cuối không có ảnh tham chiếu đủ chất lượng.</Text>}
    {request.latestFailedImageAt ? <Text style={styles.hint}>Quét lúc {new Date(request.latestFailedImageAt).toLocaleString('vi-VN')}</Text> : null}
    <View onLayout={event => { reasonY.current = event.nativeEvent.layout.y }} style={{ marginTop: 16 }}>
      <Text style={styles.imageLabel}>Lý do xác nhận (10–500 ký tự)</Text>
      <TextInput accessibilityLabel="Lý do xác nhận danh tính" value={reason} onChangeText={setReason} maxLength={500} multiline editable={!submitting}
        placeholder="Mô tả cách đã kiểm tra danh tính trực tiếp" textAlignVertical="top" style={styles.input}
        onFocus={() => scrollToY(reasonY.current)} />
      <Text style={styles.hint}>{reason.trim().length}/500 ký tự</Text>
    </View>
    {actionError ? <Text accessibilityRole="alert" style={styles.error}>{actionError}</Text> : null}
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: submitting || reason.trim().length < 10 }}
      disabled={submitting || reason.trim().length < 10} onPress={() => void onApprove(reason)}
      style={[styles.primaryButton, { marginTop: 16 }, (submitting || reason.trim().length < 10) && styles.disabled]}>
      {submitting ? <ActivityIndicator color="#fff" /> : <ShieldCheck size={18} color="#fff" />}
      <Text style={styles.primaryText}>{submitting ? 'Đang xác nhận...' : 'Xác nhận danh tính'}</Text>
    </Pressable>
    <Modal visible={Boolean(expandedImage)} transparent animationType="fade" onRequestClose={() => setExpandedImage(null)}>
      <View style={[styles.fullImageOverlay, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.row}>
          <Text style={styles.fullImageTitle}>{expandedImage?.label}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Đóng ảnh" onPress={() => setExpandedImage(null)} style={styles.iconButton}><X size={24} color="#fff" /></Pressable>
        </View>
        {expandedImage ? <Image source={{ uri: expandedImage.uri }} resizeMode="contain" style={{ flex: 1, width: '100%' }} /> : null}
      </View>
    </Modal>
  </View>
}

export function FaceManualReviewPanel({ scheduleId }: { scheduleId: string }) {
  const review = useTeacherFaceManualReview(scheduleId)
  const selected = review.requests.find(item => item.studentId === review.selectedId) ?? null
  const submitting = review.submittingId !== null

  const approve = async (reason: string) => {
    if (!selected) return
    const grant = await review.approve(selected.studentId, reason)
    if (!grant) return
    Alert.alert('Đã xác nhận danh tính', `${selected.studentName} có thể vào bài thi trước ${new Date(grant.grantExpiresAt).toLocaleTimeString('vi-VN')}.`)
  }

  return <View style={styles.card}>
    <View style={styles.row}>
      <ShieldCheck size={22} color="#2563eb" />
      <Text style={styles.title}>Xác minh danh tính ({review.requests.length})</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Làm mới yêu cầu xác minh" disabled={submitting || review.loading} onPress={() => void review.refresh()} style={styles.iconButton}>
        <RefreshCw size={18} color={submitting ? '#94a3b8' : '#2563eb'} />
      </Pressable>
    </View>
    <Text style={styles.hint}>Sinh viên quét thất bại nhiều lần cần giảng viên coi thi xác minh thủ công. Danh sách tự cập nhật mỗi 10 giây.</Text>
    {review.loading ? <ActivityIndicator color="#2563eb" style={{ marginTop: 12 }} /> : null}
    {review.error ? <Text accessibilityRole="alert" style={styles.error}>{review.error}</Text> : null}
    {review.actionError && !selected ? <Text accessibilityRole="alert" style={styles.error}>{review.actionError}</Text> : null}
    {!review.loading && !review.error && review.requests.length === 0 ? <Text style={styles.empty}>Không có sinh viên cần xác minh thủ công.</Text> : null}
    {review.requests.map(request => <View key={request.studentId} style={styles.request}>
      <Text style={styles.studentName}>{request.studentName}</Text>
      <Text style={styles.hint}>{request.studentCode} · Thất bại {request.failedAttempts} lần</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`Xem và xác nhận ${request.studentName}`} disabled={submitting} onPress={() => review.select(request.studentId)} style={[styles.secondaryButton, { marginTop: 10 }]}>
        <Text style={styles.secondaryText}>Xem và xác nhận</Text>
      </Pressable>
    </View>)}
    <FullScreenFormModal title="Xác minh khuôn mặt thủ công" visible={Boolean(selected)} onClose={review.close} closeDisabled={submitting}>
      {selected ? <ReviewForm key={selected.studentId} scheduleId={scheduleId} request={selected} submitting={submitting} actionError={review.actionError} onApprove={approve} /> : null}
    </FullScreenFormModal>
  </View>
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, color: '#0f172a', fontSize: 16, fontWeight: '800' },
  hint: { color: '#64748b', fontSize: 12, lineHeight: 18, marginTop: 5 },
  iconButton: { padding: 10 },
  error: { color: '#b91c1c', marginTop: 12, fontSize: 13, lineHeight: 19 },
  empty: { color: '#64748b', marginTop: 14, fontSize: 13 },
  request: { marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#e2e8f0' },
  studentName: { color: '#0f172a', fontSize: 15, fontWeight: '700' },
  secondaryButton: { alignSelf: 'flex-start', backgroundColor: '#eff6ff', borderRadius: 9, paddingHorizontal: 14, paddingVertical: 11 },
  secondaryText: { color: '#2563eb', fontSize: 13, fontWeight: '700' },
  primaryButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 14, backgroundColor: '#2563eb', borderRadius: 10 },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  disabled: { opacity: 0.5 },
  notice: { marginVertical: 14, padding: 12, color: '#92400e', backgroundColor: '#fffbeb', borderRadius: 10, lineHeight: 21, fontSize: 13 },
  missingImage: { color: '#64748b', backgroundColor: '#f1f5f9', borderRadius: 10, padding: 16, marginVertical: 8, lineHeight: 20 },
  imageCard: { padding: 12, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 12, marginBottom: 12 },
  imageLabel: { color: '#334155', fontWeight: '700', fontSize: 13, marginBottom: 8 },
  image: { height: 230, width: '100%', borderRadius: 8, backgroundColor: '#e2e8f0' },
  imageHint: { color: '#2563eb', textAlign: 'center', fontSize: 12, marginTop: 8 },
  imageState: { minHeight: 180, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 10 },
  input: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, minHeight: 120, padding: 12, color: '#0f172a', fontSize: 14 },
  fullImageOverlay: { flex: 1, backgroundColor: '#020617', paddingHorizontal: 12 },
  fullImageTitle: { flex: 1, color: '#fff', fontSize: 14, fontWeight: '600' },
})
