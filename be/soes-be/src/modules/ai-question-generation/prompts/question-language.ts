export type QuestionOutputLanguage = 'vi' | 'en' | 'source'

const EXPLICIT_ENGLISH_RE = /\b(?:bằng\s+tiếng\s+anh|tiếng\s+anh|in\s+english|english\s+only|use\s+english|write\s+in\s+english)\b/i
const EXPLICIT_VIETNAMESE_RE = /\b(?:bằng\s+tiếng\s+việt|tiếng\s+việt|in\s+vietnamese|dịch\s+sang\s+tiếng\s+việt)\b/i
const VIETNAMESE_DIACRITIC_RE = /[àáâãăạảấầẩẫậắằẳẵặèéêẹẻẽếềểễệìíịỉĩòóôõơọỏốồổỗộớờởỡợùúûũưụủứừửữựỳýỵỷỹđ]/i
const UNACCENTED_VIETNAMESE_WORDS = new Set([
  'bai', 'bang', 'cac', 'cau', 'cho', 'chuong', 'co', 'cua', 'de', 'dem',
  'duoc', 'giai', 'giup', 'hay', 'hoi', 'khong', 'kiem', 'la', 'lap', 'luyen',
  'mang', 'mot', 'muc', 'nay', 'nhung', 'on', 'phan', 'sau', 'sinh', 'tap',
  'tao', 'the', 'thich', 'tieng', 'tinh', 'toi', 'tra', 'trinh', 'trong', 'tu',
  'va', 've', 'viet', 'voi', 'vong',
])

/**
 * Determine the target output language from the teacher's prompt and generation mode.
 * Defaults to Vietnamese unless English is explicitly requested/written, or preserves
 * the original exam language during extraction.
 */
export function detectQuestionLanguage(userPrompt?: string | null, extraction = false): QuestionOutputLanguage {
  const text = userPrompt?.trim() ?? ''
  if (EXPLICIT_ENGLISH_RE.test(text)) return 'en'
  if (EXPLICIT_VIETNAMESE_RE.test(text)) return 'vi'
  if (extraction) return 'source'
  if (!text || VIETNAMESE_DIACRITIC_RE.test(text)) return 'vi'
  const words = text.normalize('NFKC').toLowerCase().match(/[a-z]+/g) ?? []
  if (words.length < 2) return 'vi'
  if (words.some((word) => UNACCENTED_VIETNAMESE_WORDS.has(word))) return 'vi'
  return 'en'
}
