export const LOOP_REQUIREMENT_OPTIONS = [
  { value: '', label: 'Không quy định loại vòng lặp' },
  { value: 'ANY', label: 'Vòng lặp bất kỳ: for, while hoặc do-while' },
  { value: 'FOR_OR_WHILE', label: 'for hoặc while — chỉ cần một trong hai' },
  { value: 'WHILE', label: 'Bắt buộc sử dụng while' },
  { value: 'FOR', label: 'Bắt buộc sử dụng for' },
]
export function loopRequirementLabel(value?: string | null) {
  return value ? LOOP_REQUIREMENT_OPTIONS.find(item => item.value === value)?.label ?? '' : ''
}
