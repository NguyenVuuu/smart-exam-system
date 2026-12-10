import { useEffect, useState } from 'react'
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { duplicateQuestion, listQuestionSubjects } from '../../../api/teacher-questions.api'
import { ChoicePicker } from '../../ui/ChoicePicker'
import { FullScreenFormModal } from '../../ui/FullScreenFormModal'
import { ScreenState } from '../../ui/ScreenState'
import type { ProgrammingLanguage, QuestionSubject, TeacherQuestion } from '../../../types/teacher-questions.types'

const LANGUAGE_OPTIONS: Array<{ value: ProgrammingLanguage; label: string }> = [
  { value: 'JAVA', label: 'Java (OpenJDK 13.0.1)' },
  { value: 'CPP', label: 'C++ (GCC 9.2.0)' },
  { value: 'C', label: 'C (GCC 9.2.0)' },
  { value: 'PYTHON', label: 'Python (3.8.1)' },
]

interface Props {
  question: TeacherQuestion
  onClose: () => void
  onDone: () => void
}

export function DuplicateQuestionModal({ question, onClose, onDone }: Props) {
  const [subjects, setSubjects] = useState<QuestionSubject[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [title, setTitle] = useState(`${question.title} (Bản sao)`.slice(0, 200))
  const [subjectId, setSubjectId] = useState(question.subject.id)
  const [language, setLanguage] = useState<ProgrammingLanguage>(question.language ?? 'JAVA')

  useEffect(() => {
    let active = true
    listQuestionSubjects()
      .then((items) => {
        if (!active) return
        const hasCurrent = items.some((item) => item.id === question.subject.id)
        setSubjects(hasCurrent ? items : [{ id: question.subject.id, name: question.subject.name, code: question.subject.code }, ...items])
      })
      .catch(() => {
        if (active) setSubjects([{ id: question.subject.id, name: question.subject.name, code: question.subject.code }])
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [question])

  async function handleSave() {
    const trimmed = title.trim()
    if (!trimmed) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập tiêu đề cho câu hỏi bản sao.')
      return
    }
    setSaving(true)
    try {
      await duplicateQuestion(question.id, {
        title: trimmed,
        subjectId,
        language: question.type === 'PROGRAMMING' ? language : undefined,
      })
      Alert.alert('Thành công', 'Đã sao chép câu hỏi vào ngân hàng cá nhân.')
      onDone()
    } catch {
      Alert.alert('Không thể sao chép', 'Vui lòng kiểm tra lại môn học hoặc thử lại sau.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <FullScreenFormModal title="Sao chép câu hỏi" visible onClose={onClose} closeDisabled={saving}>
      {loading ? (
        <ScreenState kind="loading" />
      ) : (
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <Text style={styles.hint}>
            Tạo bản sao mới trong ngân hàng cá nhân (giữ nguyên nội dung, đáp án và toàn bộ test case). Bạn có thể đổi sang môn học khác hoặc ngôn ngữ lập trình khác.
          </Text>

          <View style={styles.field}>
            <Text style={styles.label}>Tiêu đề bản sao</Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Nhập tiêu đề câu hỏi..."
              placeholderTextColor="#94a3b8"
              maxLength={200}
              style={styles.input}
            />
          </View>

          <ChoicePicker
            label="Môn học"
            placeholder="Chọn môn học"
            options={subjects.map((item) => ({
              value: item.id,
              label: item.code ? `${item.code} · ${item.name}` : item.name,
            }))}
            selectedValues={[subjectId]}
            onToggle={(value) => setSubjectId(value)}
          />

          {question.type === 'PROGRAMMING' && (
            <ChoicePicker
              label="Ngôn ngữ lập trình"
              placeholder="Chọn ngôn ngữ"
              options={LANGUAGE_OPTIONS}
              selectedValues={[language]}
              onToggle={(value) => setLanguage(value as ProgrammingLanguage)}
            />
          )}

          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              disabled={saving}
              onPress={onClose}
              style={[styles.button, styles.cancelButton]}
            >
              <Text style={styles.cancelText}>Hủy</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={saving}
              onPress={() => void handleSave()}
              style={[styles.button, styles.saveButton, saving && styles.disabled]}
            >
              <Text style={styles.saveText}>{saving ? 'Đang sao chép...' : 'Lưu bản sao'}</Text>
            </Pressable>
          </View>
        </ScrollView>
      )}
    </FullScreenFormModal>
  )
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 16 },
  hint: { fontSize: 13, lineHeight: 19, color: '#475569', backgroundColor: '#eff6ff', padding: 12, borderRadius: 12 },
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: '700', color: '#334155' },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    paddingHorizontal: 14,
    paddingVertical: 0,
    fontSize: 15,
    color: '#0f172a',
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  actions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  button: { flex: 1, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  cancelButton: { backgroundColor: '#f1f5f9' },
  cancelText: { color: '#475569', fontWeight: '700', fontSize: 14 },
  saveButton: { backgroundColor: '#2563eb' },
  saveText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  disabled: { opacity: 0.6 },
})
