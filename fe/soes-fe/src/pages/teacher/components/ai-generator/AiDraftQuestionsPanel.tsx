import React, { useMemo, useState } from 'react'
import { CheckCircle2, Sparkles, Trash2 } from 'lucide-react'
import { AiDraftQuestionCard } from './AiDraftQuestionCard'
import type { AIDraftQuestion } from '../../types/teacher-question-bank.types'
import { AiGenerationStatus } from './AiGenerationStatus'
import type { AiGenerationProgress } from '../../hooks/useAiGenerationProgress'

interface AiDraftQuestionsPanelProps {
  draftPanelHeight?: number
  draftQuestions: AIDraftQuestion[]
  isGenerating: boolean
  progress: AiGenerationProgress
  collapsedDraftQuestionIds: string[]
  expandedDraftTestCaseIds: Record<string, string[]>
  onApproveAllAvailable: () => void
  onClearDraftQuestions: () => void
  onToggleDraftQuestionCollapse: (questionId: string) => void
  onToggleDraftTestCase: (questionId: string, testCaseId: string) => void
  onUpdateDraftField: <K extends keyof AIDraftQuestion>(
    id: string,
    field: K,
    value: AIDraftQuestion[K],
  ) => void
  onUpdateDraftOptionContent: (questionId: string, optionId: string, content: string) => void
  onUpdateDraftOptionCorrect: (questionId: string, optionId: string, checked: boolean) => void
  onUpdateDraftTestCases: (
    questionId: string,
    testCases: NonNullable<AIDraftQuestion['testCases']>,
  ) => void
  onUpdateDraftStatus: (id: string, status: AIDraftQuestion['status']) => void
  onEditDraftTopics: (question: AIDraftQuestion) => void
}

export const AiDraftQuestionsPanel: React.FC<AiDraftQuestionsPanelProps> = ({
  draftPanelHeight,
  draftQuestions,
  isGenerating,
  progress,
  collapsedDraftQuestionIds,
  expandedDraftTestCaseIds,
  onApproveAllAvailable,
  onClearDraftQuestions,
  onToggleDraftQuestionCollapse,
  onToggleDraftTestCase,
  onUpdateDraftField,
  onUpdateDraftOptionContent,
  onUpdateDraftOptionCorrect,
  onUpdateDraftTestCases,
  onUpdateDraftStatus,
  onEditDraftTopics,
}) => {
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'OBJECTIVE' | 'PROGRAMMING'>('ALL')
  const objectiveCount = useMemo(
    () => draftQuestions.filter((q) => q.type !== 'PROGRAMMING').length,
    [draftQuestions],
  )
  const programmingCount = draftQuestions.length - objectiveCount
  const showTypeFilter = objectiveCount > 0 && programmingCount > 0
  const activeFilter = showTypeFilter ? typeFilter : 'ALL'
  const visibleQuestions = useMemo(
    () =>
      draftQuestions
        .map((question, originalIndex) => ({ question, originalIndex }))
        .filter(({ question }) => {
          if (activeFilter === 'OBJECTIVE') return question.type !== 'PROGRAMMING'
          if (activeFilter === 'PROGRAMMING') return question.type === 'PROGRAMMING'
          return true
        }),
    [draftQuestions, activeFilter],
  )

  return (
    <section
      className="flex min-h-[620px] flex-col overflow-hidden rounded-xl border border-gray-100 bg-white p-5 shadow-sm xl:min-h-0"
      style={draftPanelHeight ? { height: draftPanelHeight } : undefined}
    >
      <div className="flex items-center justify-between gap-3 border-b border-gray-100 pb-4">
        <div>
          <h2 className="text-sm font-bold text-gray-950">Câu hỏi nháp</h2>
          <p className="mt-1 text-xs text-gray-500">
            Duyệt từng câu trước khi lưu vào ngân hàng cá nhân.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {draftQuestions.length > 0 && (
            <>
              <button
                type="button"
                onClick={onApproveAllAvailable}
                className="flex items-center gap-1 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 transition-colors hover:bg-emerald-100"
              >
                <CheckCircle2 size={14} />
                Chấp nhận tất cả
              </button>
              <button
                type="button"
                onClick={onClearDraftQuestions}
                className="flex items-center gap-1 rounded-lg bg-gray-100 px-3 py-1.5 text-xs font-bold text-gray-600 transition-colors hover:bg-rose-50 hover:text-rose-700"
              >
                <Trash2 size={14} />
                Xóa nháp
              </button>
            </>
          )}
          <span className="rounded-lg bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
            {draftQuestions.filter((item) => item.status === 'APPROVED').length} / {draftQuestions.length} đã duyệt
          </span>
        </div>
      </div>

      {isGenerating ? (
        <AiGenerationStatus
          progress={progress}
          className="min-h-[460px] rounded-xl border border-dashed border-blue-200 bg-blue-50/20"
        />
      ) : draftQuestions.length === 0 ? (
        <div className="flex min-h-[460px] flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 text-center">
          <Sparkles size={28} className="text-blue-500" />
          <p className="mt-3 text-sm font-bold text-gray-950">Chưa có câu hỏi nháp</p>
          <p className="mt-1 max-w-sm text-xs text-gray-500">
            Chọn nguồn dữ liệu và chế độ xử lý, sau đó bấm sinh câu hỏi.
          </p>
        </div>
      ) : (
        <>
          {showTypeFilter && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {[
                { key: 'ALL' as const, label: `Tất cả (${draftQuestions.length})` },
                { key: 'OBJECTIVE' as const, label: `Trắc nghiệm (${objectiveCount})` },
                { key: 'PROGRAMMING' as const, label: `Lập trình (${programmingCount})` },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setTypeFilter(tab.key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                    activeFilter === tab.key
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
          <div className="mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
            {visibleQuestions.map(({ question, originalIndex }) => (
              <AiDraftQuestionCard
                key={question.id}
                question={question}
                index={originalIndex}
              isCollapsed={collapsedDraftQuestionIds.includes(question.id)}
              expandedTcIds={expandedDraftTestCaseIds[question.id] ?? []}
              onToggleCollapse={onToggleDraftQuestionCollapse}
              onToggleExpandTc={onToggleDraftTestCase}
              onUpdateField={onUpdateDraftField}
              onUpdateOptionContent={onUpdateDraftOptionContent}
              onUpdateOptionCorrect={onUpdateDraftOptionCorrect}
              onUpdateTestCases={onUpdateDraftTestCases}
              onUpdateStatus={onUpdateDraftStatus}
              onEditTopics={onEditDraftTopics}
            />
          ))}
          </div>
        </>
      )}
    </section>
  )
}
