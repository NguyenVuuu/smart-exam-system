import type { TakeExamLanguage } from '../../../types/take-exam.types'

const JAVA_SNIPPETS = [
  {
    name: 'main',
    detail: 'public static void main(String[] args)',
    documentation: 'Tạo hàm main trong thân lớp. Con trỏ được đặt vào thân hàm.',
    snippet: 'public static void main(String[] args) {\n\t$0\n}',
  },
  {
    name: 'psvm',
    detail: 'public static void main(String[] args)',
    documentation: 'Tạo hàm main trong thân lớp. Con trỏ được đặt vào thân hàm.',
    snippet: 'public static void main(String[] args) {\n\t$0\n}',
  },
  {
    name: 'sysout',
    detail: 'System.out.println();',
    documentation: 'In ra màn hình và xuống dòng. Nhập giá trị trong ngoặc; nhấn Tab để đi tiếp.',
    snippet: 'System.out.println(${1});$0',
  },
  {
    name: 'sout',
    detail: 'System.out.println();',
    documentation: 'In ra màn hình và xuống dòng. Nhập giá trị trong ngoặc; nhấn Tab để đi tiếp.',
    snippet: 'System.out.println(${1});$0',
  },
]

export function getProgrammingSnippetCandidates(language: TakeExamLanguage, beforeWord: string) {
  // Templates start on a fresh line, never after a member access or expression.
  return language === 'JAVA' && /^\s*$/.test(beforeWord) ? JAVA_SNIPPETS : []
}
