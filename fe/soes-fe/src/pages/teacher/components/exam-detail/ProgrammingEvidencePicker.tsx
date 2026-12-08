import type { ProgrammingEvidenceSelection } from '../../types/programming-evidence.types'
import type { AdjustmentType } from './score-adjustment-options'
import type { useProgrammingEvidence } from './programming-evidence'
import { SystemGradingEvidencePanel } from './SystemGradingEvidencePanel'
import { ManualGradingEvidencePanel } from './ManualGradingEvidencePanel'

export function ProgrammingEvidencePicker(props: {
  query: ReturnType<typeof useProgrammingEvidence>; adjustmentType: AdjustmentType;
  value: ProgrammingEvidenceSelection[]; onChange: (value: ProgrammingEvidenceSelection[]) => void;
}) {
  if (props.adjustmentType === 'SYSTEM_ERROR') return <SystemGradingEvidencePanel {...props} />
  if (props.adjustmentType === 'MANUAL_REVIEW') return <ManualGradingEvidencePanel {...props} />
  return null
}
