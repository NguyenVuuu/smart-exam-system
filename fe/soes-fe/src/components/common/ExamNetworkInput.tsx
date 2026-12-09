import { useEffect, useRef, useState } from 'react'
import { apiClient } from '../../api/axios'

export function OnlineIpNotice() {
  return <p className="text-xs text-slate-500">Không chặn IP; hệ thống cảnh báo giám thị khi đổi IP hoặc trùng IP. Các cảnh báo này không tự trừ điểm hay kết thúc bài.</p>
}

export default function ExamNetworkInput({ value, onChange, tone = 'blue' }: {
  value: string
  onChange: (value: string) => void
  tone?: 'blue' | 'emerald'
}) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const requestRef = useRef<AbortController | null>(null)
  const latest = useRef({ value, onChange })
  useEffect(() => { latest.current = { value, onChange } }, [value, onChange])
  useEffect(() => () => { requestRef.current?.abort() }, [])

  const getCurrentIp = async () => {
    const controller = new AbortController()
    requestRef.current = controller
    setLoading(true)
    setError(null)
    try {
      const { data } = await apiClient.get<{ data: { ipAddress: string } }>('/system-settings/client-ip', { signal: controller.signal })
      if (controller.signal.aborted) return
      const ip = data.data.ipAddress
      if (!ip) throw new Error('Missing client IP')
      const entries = (latest.current.value ?? '').split(',').map(entry => entry.trim()).filter(Boolean)
      if (!entries.includes(ip)) entries.push(ip)
      latest.current.onChange(entries.join(', '))
    } catch {
      if (!controller.signal.aborted) setError('Không lấy được IP hiện tại. Vui lòng thử lại.')
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  return <div className="space-y-2">
    <input aria-label="Dải IP được phép" value={value ?? ''} onChange={event => onChange(event.target.value)}
      placeholder="VD: 113.161.72.10, 113.161.72.0/24, 113.161.73.1 - 113.161.73.50"
      className={`h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-slate-800 outline-none ${tone === 'emerald' ? 'focus:border-emerald-400' : 'focus:border-blue-400'}`} />
    <button type="button" disabled={loading} onClick={() => void getCurrentIp()}
      className={`rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50 ${tone === 'emerald' ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100' : 'bg-blue-50 text-blue-700 hover:bg-blue-100'}`}>
      {loading ? 'Đang lấy IP…' : 'Lấy IP hiện tại'}
    </button>
    <p className="text-xs text-slate-500">Nhập IP public, CIDR hoặc khoảng IP; nhiều mục cách nhau bằng dấu phẩy. Muốn lấy IP trường, hãy kết nối mạng trường trước khi bấm.</p>
    {error && <p role="alert" className="text-xs text-rose-600">{error}</p>}
  </div>
}
