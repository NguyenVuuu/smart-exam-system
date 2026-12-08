import { Info, X } from 'lucide-react'
import { useEffect, useRef } from 'react'

const examples = [
  ['Chấp nhận mọi loại vòng lặp', 'Sử dụng vòng lặp để tính tổng.', 'Có thể dùng for, while hoặc do-while.'],
  ['Chấp nhận một trong hai', 'Sử dụng for hoặc while để tính tổng.', 'Chỉ cần một trong hai, không bắt buộc cả hai.'],
  ['Bắt buộc một cách giải', 'Tính giai thừa bằng đệ quy. Không dùng vòng lặp để tính giai thừa.', 'Bài dùng vòng lặp thay đệ quy sẽ được đề nghị rà soát.'],
  ['Dùng ArrayList', 'Sử dụng ArrayList để lưu các số.', 'List<Integer> ds = new ArrayList<>(); vẫn đáp ứng vì đối tượng được tạo là ArrayList.'],
  ['Bắt buộc kiểu khai báo', 'Khai báo biến danh sách bằng ArrayList<Integer>; không dùng List<Integer> làm kiểu khai báo.', 'Phân biệt yêu cầu về kiểu biến với yêu cầu về đối tượng được tạo.'],
  ['Cấm một API', 'Tự cài đặt sắp xếp; không dùng Arrays.sort hoặc Collections.sort.', 'AI đối chiếu các lời gọi trong mã với API bị cấm.'],
]

export function ProgrammingRequirementsHelp({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  useEffect(() => { dialogRef.current?.showModal() }, [])

  return <dialog ref={dialogRef} onClose={onClose} aria-labelledby="programming-requirements-help-title"
    className="fixed inset-0 m-auto max-h-[85vh] w-[calc(100%_-_2rem)] max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-800 shadow-2xl backdrop:bg-black/50 open:flex open:flex-col">
    <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
      <h2 id="programming-requirements-help-title" className="flex items-center gap-2 text-base font-semibold"><Info size={19} className="shrink-0 text-blue-600" /> Hướng dẫn AI đối chiếu yêu cầu</h2>
      <button type="button" autoFocus onClick={() => dialogRef.current?.close()} aria-label="Đóng hướng dẫn"
        className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-600"><X size={18} /></button>
    </div>
    <div className="space-y-5 overflow-y-auto px-5 py-4 text-sm leading-6">
      <div className="rounded-xl bg-blue-50 p-3 text-blue-950">
        <p className="font-semibold">Chỉ cần viết đề như bình thường.</p>
        <p>AI tự đọc tiêu đề và mô tả để đối chiếu bài làm. Không cần chọn quy tắc hay điền lại yêu cầu đã có trong đề.</p>
      </div>
      <ol className="list-decimal space-y-2 pl-5">
        <li>Viết rõ điều bắt buộc, điều được phép hoặc điều bị cấm trong mô tả. Không quy định cách giải thì không cần thêm ràng buộc.</li>
        <li>Chỉ mở <strong>Thêm yêu cầu bổ sung</strong> khi cần ghi thêm điều chưa có trong đề. Sinh viên cũng sẽ thấy nội dung này khi làm bài; tránh viết mâu thuẫn với mô tả.</li>
        <li>Sau khi sinh viên nộp bài và hệ thống chấm xong, mở bài nộp để xem <strong>Phân tích mã nguồn bằng AI</strong>. Nếu có cảnh báo, nhấn <strong>Xem cảnh báo yêu cầu</strong> ở từng câu trước khi chốt điểm. Bài cũ có thể nhấn <strong>Phân tích bài làm</strong>.</li>
      </ol>
      <section>
        <h3 className="mb-2 font-semibold">Ví dụ cách viết yêu cầu</h3>
        <div className="space-y-3">
          {examples.map(([title, statement, meaning]) => <div key={title} className="rounded-xl border border-slate-200 p-3">
            <p className="font-semibold text-slate-900">{title}</p>
            <blockquote className="my-1 border-l-2 border-blue-300 pl-3 text-blue-900">{statement}</blockquote>
            <p className="text-xs leading-5 text-slate-600">{meaning}</p>
          </div>)}
        </div>
      </section>
      <p className="rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-950">AI dẫn lại yêu cầu trong đề và bằng chứng từ mã. Yêu cầu mơ hồ hoặc thiếu bằng chứng sẽ được ghi là chưa đủ căn cứ. AI có thể nhận xét sai hoặc bỏ sót; giảng viên xem xét và quyết định, điểm testcase không tự thay đổi.</p>
    </div>
    <div className="flex shrink-0 justify-end border-t border-slate-100 px-5 py-3">
      <button type="button" onClick={() => dialogRef.current?.close()} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">Đã hiểu</button>
    </div>
  </dialog>
}
