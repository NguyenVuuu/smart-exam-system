import { aiAgentConfig } from '../config'
import { logger } from '../lib/logger'
import { processRequirementReviewQueue } from '../modules/ai-agents/services/requirement-review.workflow'

let timer: NodeJS.Timeout | undefined
let active: Promise<void> | undefined
export function startProgrammingReviewJobs() {
  if (timer) return
  const tick = () => {
    if (!aiAgentConfig.enabled) return
    active ??= processRequirementReviewQueue()
      .catch(error => logger.warn('Programming review queue failed', { error: String(error) }))
      .finally(() => { active = undefined })
  }
  timer = setInterval(tick, 15_000)
  timer.unref()
  tick()
}
export async function stopProgrammingReviewJobs() {
  if (timer) clearInterval(timer)
  timer = undefined
  await active
}
