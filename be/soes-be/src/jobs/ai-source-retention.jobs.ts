import { logger } from '../lib/logger'
import { purgeExpiredAiSources } from '../modules/ai-question-generation/services/ai-source-retention.service'

let timer: NodeJS.Timeout | undefined
let activeRun: Promise<void> | undefined

export function startAiSourceRetentionJobs() {
  if (timer) return
  const tick = () => {
    activeRun ??= purgeExpiredAiSources()
      .then(result => { logger.info('AI source retention cleanup completed', result) })
      .catch(error => { logger.error('AI source retention cleanup failed', { error: String(error) }) })
      .finally(() => { activeRun = undefined })
  }
  timer = setInterval(tick, 60 * 60 * 1000)
  timer.unref()
  tick()
}

export async function stopAiSourceRetentionJobs() {
  if (timer) clearInterval(timer)
  timer = undefined
  await activeRun
}
