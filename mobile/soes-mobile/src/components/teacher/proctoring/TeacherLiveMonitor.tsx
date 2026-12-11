import { useState } from 'react'
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { Camera, Monitor, RefreshCw, X } from 'lucide-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { useTeacherLiveProctoring } from '../../../hooks/useTeacherLiveProctoring'
import { LiveVideo } from './LiveVideo'
import { canWatchLive } from '../../../utils/liveProctoring'

const statusLabels = {
  IDLE: 'Chưa mở luồng', REQUESTING: 'Đang yêu cầu hình ảnh...',
  CONNECTING: 'Đang kết nối...', CONNECTED: 'Đang xem trực tiếp',
}

export function TeacherLiveMonitor({ live }: { live: ReturnType<typeof useTeacherLiveProctoring> }) {
  const insets = useSafeAreaInsets()
  const [search, setSearch] = useState('')
  const keyword = search.trim().toLocaleLowerCase('vi')
  const students = live.students.filter(student => `${student.studentName} ${student.studentCode}`.toLocaleLowerCase('vi').includes(keyword))
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Text style={styles.title}>Camera & màn hình trực tiếp</Text>
        <Pressable accessibilityLabel="Làm mới danh sách sinh viên" onPress={() => void live.reload()} style={styles.icon}>
          <RefreshCw size={18} color="#2563eb" />
        </Pressable>
      </View>
      <Text style={styles.hint}>{live.realtime ? 'Đã kết nối giám sát' : 'Đang kết nối máy chủ giám sát...'} · {live.students.filter(student => student.isOnline && student.attemptStatus === 'IN_PROGRESS').length} sinh viên đang thi</Text>
      <TextInput accessibilityLabel="Tìm sinh viên" placeholder="Tìm tên hoặc mã sinh viên" value={search} onChangeText={setSearch} style={styles.search} />
      {live.error ? <Text accessibilityRole="alert" style={styles.error}>{live.error}</Text> : null}
      {live.studentsLoading ? <ActivityIndicator color="#2563eb" /> : null}
      {live.studentsError ? <Text accessibilityRole="alert" style={styles.error}>{live.studentsError}</Text> : null}
      {!live.studentsLoading && !live.studentsError && students.length === 0 ? <Text style={styles.hint}>Chưa có sinh viên phù hợp trong ca thi.</Text> : null}
      <ScrollView nestedScrollEnabled style={{ maxHeight: 380 }}>
        {students.map(student => {
          return (
            <View key={student.attemptId} style={styles.student}>
              <Text style={styles.name}>{student.studentName}</Text>
              <Text style={styles.hint}>{student.studentCode} · {student.attemptStatus !== 'IN_PROGRESS' ? 'Đã kết thúc' : student.isOnline ? 'Đang thi' : 'Mất kết nối'}</Text>
              <View style={[styles.row, { marginTop: 10 }]}>
                {(['WEBCAM', 'SCREEN'] as const).map(type => {
                  const isCamera = type === 'WEBCAM'
                  const enabled = live.realtime && canWatchLive(student, type)
                  const Icon = isCamera ? Camera : Monitor
                  const label = isCamera ? 'Camera' : 'Màn hình'
                  return (
                    <Pressable key={type} accessibilityRole="button" accessibilityLabel={`Xem ${label.toLowerCase()} của ${student.studentName}`} accessibilityState={{ disabled: !enabled }} disabled={!enabled} onPress={() => void live.start(student, type)} style={[styles.button, !enabled && styles.disabled]}>
                      <Icon size={16} color={enabled ? '#2563eb' : '#94a3b8'} />
                      <Text style={[styles.buttonText, !enabled && { color: '#94a3b8' }]}>{label}{!enabled ? ' chưa sẵn sàng' : ''}</Text>
                    </Pressable>
                  )
                })}
              </View>
            </View>
          )
        })}
      </ScrollView>
      <Modal visible={Boolean(live.selection)} animationType="slide" onRequestClose={live.stop} supportedOrientations={['portrait', 'landscape']}>
        <View style={[styles.viewer, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <View style={[styles.row, { padding: 16 }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.viewerTitle}>{live.selection?.streamType === 'SCREEN' ? 'Màn hình' : 'Camera'} · {live.selection?.student.studentName}</Text>
              <Text style={styles.viewerHint}>{live.selection?.student.studentCode} · {statusLabels[live.status]}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Dừng xem trực tiếp" onPress={live.stop} style={styles.icon}><X size={24} color="#fff" /></Pressable>
          </View>
          <View style={{ flex: 1 }}>
            {live.stream ? <LiveVideo stream={live.stream} /> : <View style={styles.waiting}><ActivityIndicator color="#fff" size="large" /><Text style={styles.viewerHint}>{statusLabels[live.status]}</Text></View>}
          </View>
          <Pressable accessibilityRole="button" onPress={live.stop} style={styles.stop}><Text style={styles.viewerTitle}>Dừng xem</Text></Pressable>
        </View>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  title: { flex: 1, color: '#0f172a', fontSize: 16, fontWeight: '800' },
  hint: { color: '#64748b', fontSize: 12, marginTop: 5 },
  icon: { padding: 10 },
  search: { borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 9, padding: 10, marginVertical: 12, color: '#0f172a' },
  error: { color: '#b91c1c', paddingVertical: 10, fontSize: 13 },
  student: { paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  name: { color: '#0f172a', fontSize: 14, fontWeight: '700' },
  button: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#eff6ff', borderRadius: 8, padding: 10 },
  buttonText: { color: '#2563eb', fontSize: 12, fontWeight: '600' },
  disabled: { backgroundColor: '#f1f5f9' },
  viewer: { flex: 1, backgroundColor: '#020617' },
  viewerTitle: { color: '#fff', fontSize: 15, fontWeight: '700' },
  viewerHint: { color: '#cbd5e1', fontSize: 12, marginTop: 8 },
  waiting: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  stop: { alignSelf: 'center', borderRadius: 10, backgroundColor: '#b91c1c', paddingHorizontal: 24, paddingVertical: 12, margin: 16 },
})
