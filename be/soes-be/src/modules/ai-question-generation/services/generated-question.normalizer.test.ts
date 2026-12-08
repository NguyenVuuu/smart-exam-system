import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { cleanEscapedText, cleanPlainTextMath, normalizeObjectiveFields, safeTruncate } from './generated-question.normalizer'
import { generatedQuestionSchema } from '../schemas/generated-question.schema'

describe('generated-question.normalizer', () => {
  describe('cleanEscapedText', () => {
    it('cleans escaped double and single quotes and math symbols', () => {
      const escaped = 'In ra \\"YES\\" nếu đúng, ngược lại in ra \\"NO\\". Tham số \\$N\\$.'
      assert.equal(cleanEscapedText(escaped), 'In ra "YES" nếu đúng, ngược lại in ra "NO". Tham số $N$.')
    })

    it('cleans LaTeX relational operators to clean Unicode symbols', () => {
      const latex = 'Cho số nguyên $N$ (với $1 \\le N \\le 100$), phần tử $A[i] \\ge 0$.'
      assert.equal(cleanEscapedText(latex), 'Cho số nguyên $N$ (với $1 ≤ N ≤ 100$), phần tử $A[i] ≥ 0$.')
    })

    it('unescapes literal newline and tab sequences', () => {
      const escaped = 'Dòng 1\\nDòng 2\\r\\nDòng 3\\tTab'
      assert.equal(cleanEscapedText(escaped), 'Dòng 1\nDòng 2\nDòng 3\tTab')
    })
  })

  describe('cleanPlainTextMath', () => {
    it('removes math dollar delimiters and converts LaTeX operators', () => {
      const text = 'Chương trình đọc số phần tử $N$, sau đó đọc mảng $N$ phần tử. Duyệt qua các phần tử từ chỉ số 0 đến $N-1$, kiểm tra nếu chỉ số % 2 != 0 và phần tử % 2 == 0 ($1 \\le N \\le 100$).'
      assert.equal(
        cleanPlainTextMath(text),
        'Chương trình đọc số phần tử N, sau đó đọc mảng N phần tử. Duyệt qua các phần tử từ chỉ số 0 đến N-1, kiểm tra nếu chỉ số % 2 != 0 và phần tử % 2 == 0 (1 ≤ N ≤ 100).'
      )
    })
  })

  describe('safeTruncate', () => {
    it('keeps text under 200 characters unchanged', () => {
      const text = 'Một câu hỏi ngắn gọn dưới 200 ký tự.'
      assert.equal(safeTruncate(text, 200), text)
    })

    it('truncates text over 200 characters gracefully at word boundary with ellipsis', () => {
      const longText = 'Trong ngôn ngữ lập trình Java, từ khóa nào sau đây được sử dụng để ngăn chặn việc một phương thức bị ghi đè bởi bất kỳ lớp con nào kế thừa từ lớp chứa phương thức đó? Hãy chọn phương án đúng nhất trong các phương án được liệt kê dưới đây.'
      assert.ok(longText.length > 200)
      const truncated = safeTruncate(longText, 200)
      assert.ok(truncated.length <= 200)
      assert.ok(truncated.endsWith('...'))
      assert.ok(truncated.length >= 170)
    })
  })

  describe('normalizeObjectiveFields', () => {
    it('normalizes explanation escapes and math without changing the programming title', () => {
      const question = {
        type: 'PROGRAMMING',
        title: 'Array sum',
        content: 'Input:\\n$N$ integers',
        explanation: 'Read $N$.\\nSum $N$ values.',
      }
      normalizeObjectiveFields({ questions: [question] })
      assert.equal(question.title, 'Array sum')
      assert.equal(question.content, 'Input:\n$N$ integers')
      assert.equal(question.explanation, 'Read N.\nSum N values.')
    })

    it('preserves full content while truncating title <= 200 for long objective questions', () => {
      const longQuestionText = 'Trong lập trình Java hướng đối tượng, khi bạn xây dựng một lớp con kế thừa từ một lớp cha và muốn đảm bảo rằng một phương thức cụ thể không bao giờ bị ghi đè bởi bất kỳ lớp con nào khác trong hệ thống phân cấp kế thừa, từ khóa nào sau đây là bắt buộc phải được khai báo trước chữ ký của phương thức đó?'
      assert.ok(longQuestionText.length > 250)

      const payload = {
        questions: [
          {
            title: longQuestionText,
            content: longQuestionText,
            type: 'SINGLE_CHOICE',
            difficulty: 'MEDIUM',
            difficultyReason: 'Lý do: Đòi hỏi nhớ và phân biệt từ khóa.',
            explanation: 'Từ khóa final ngăn chặn việc ghi đè phương thức.',
            options: [
              { content: 'final', isCorrect: true },
              { content: 'static', isCorrect: false },
              { content: 'abstract', isCorrect: false },
              { content: 'synchronized', isCorrect: false },
            ],
          },
        ],
      }

      const normalized = normalizeObjectiveFields(payload) as typeof payload
      const q = normalized.questions[0]

      // content preserves the full text
      assert.equal(q.content, longQuestionText)
      // title is safely truncated <= 200
      assert.ok(q.title.length <= 200)
      assert.ok(q.title.endsWith('...'))
      // difficultyReason is cleaned
      assert.equal(q.difficultyReason, 'Đòi hỏi nhớ và phân biệt từ khóa.')

      // Passes Zod validation without "Too big: expected string to have <=200 characters" error
      const parsed = generatedQuestionSchema.safeParse(q)
      assert.equal(parsed.success, true)
    })

    it('truncates overlong title for programming questions', () => {
      const longTitle = 'Viết chương trình tính toán ma trận và tìm đường đi ngắn nhất giữa hai đỉnh bất kỳ trong đồ thị vô hướng có trọng số dương sử dụng thuật toán Dijkstra tối ưu với hàng đợi ưu tiên min-heap kết hợp danh sách kề biểu diễn đồ thị.'
      assert.ok(longTitle.length > 200)

      const payload = {
        questions: [
          {
            title: longTitle,
            content: 'Chi tiết bài toán Dijkstra...',
            type: 'PROGRAMMING',
            difficulty: 'HARD',
            difficultyReason: 'Đòi hỏi cài đặt cấu trúc dữ liệu heap.',
            explanation: 'Sử dụng priority queue.',
            language: 'JAVA',
            options: [],
            timeLimitMs: 2000,
            memoryLimitMb: 256,
            maxCodeSizeKb: 256,
            testCases: [
              { input: '1\n', expectedOutput: '1\n', isHidden: false },
            ],
          },
        ],
      }

      const normalized = normalizeObjectiveFields(payload) as typeof payload
      const q = normalized.questions[0]
      assert.ok(q.title.length <= 200)

      const parsed = generatedQuestionSchema.safeParse(q)
      assert.equal(parsed.success, true)
    })

    it('normalizes TRUE_FALSE with extra filler options or prefixed labels into exactly Đúng and Sai', () => {
      const payload = {
        questions: [
          {
            title: 'Trong Java, một lớp chỉ có thể kế thừa trực tiếp từ một lớp cha duy nhất.',
            content: 'Trong Java, một lớp chỉ có thể kế thừa trực tiếp từ một lớp cha duy nhất.',
            type: 'TRUE_FALSE',
            difficulty: 'EASY',
            difficultyReason: 'Nhận biết quy tắc đơn kế thừa trong Java.',
            explanation: 'Java chỉ hỗ trợ đơn kế thừa giữa các lớp.',
            options: [
              { content: 'A. Đúng.', isCorrect: true },
              { content: 'B. Sai.', isCorrect: false },
              { content: 'C. Không xác định', isCorrect: false },
              { content: 'D. Cả hai đều sai', isCorrect: false },
            ],
          },
        ],
      }

      const normalized = normalizeObjectiveFields(payload) as typeof payload
      const q = normalized.questions[0]
      assert.deepEqual(q.options, [
        { content: 'Đúng', isCorrect: true },
        { content: 'Sai', isCorrect: false },
      ])
      assert.equal(generatedQuestionSchema.safeParse(q).success, true)
    })

    it('synthesizes the missing opposite option when TRUE_FALSE returns only one valid option', () => {
      const payload = {
        questions: [
          {
            title: 'Ngăn xếp (Stack) hoạt động theo nguyên tắc FIFO.',
            content: 'Ngăn xếp (Stack) hoạt động theo nguyên tắc FIFO.',
            type: 'TRUE_FALSE',
            difficulty: 'EASY',
            difficultyReason: 'Nhận biết đặc trưng cấu trúc dữ liệu Stack.',
            explanation: 'Stack hoạt động theo nguyên tắc LIFO.',
            options: [{ content: 'False.', isCorrect: true }],
          },
        ],
      }

      const normalized = normalizeObjectiveFields(payload) as typeof payload
      const q = normalized.questions[0]
      assert.deepEqual(q.options, [
        { content: 'Đúng', isCorrect: false },
        { content: 'Sai', isCorrect: true },
      ])
      assert.equal(generatedQuestionSchema.safeParse(q).success, true)
    })

    it('leaves malformed TRUE_FALSE untouched when the marked correct option is not Đúng/Sai', () => {
      const payload = {
        questions: [
          {
            title: 'Phát biểu kiểm thử.',
            content: 'Phát biểu kiểm thử.',
            type: 'TRUE_FALSE',
            difficulty: 'EASY',
            difficultyReason: 'Kiểm tra nhận diện lỗi.',
            explanation: 'Giải thích.',
            options: [
              { content: 'Đúng', isCorrect: false },
              { content: 'Sai', isCorrect: false },
              { content: 'Không rõ', isCorrect: true },
            ],
          },
        ],
      }

      const normalized = normalizeObjectiveFields(payload) as typeof payload
      assert.equal(generatedQuestionSchema.safeParse(normalized.questions[0]).success, false)
    })
  })
})
