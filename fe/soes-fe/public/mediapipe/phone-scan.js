const PhoneScan = (() => {
  const MIN_CONFIDENCE = 0.6
  const CANDIDATE_CONFIDENCE = 0.3
  const STRONG_CONFIDENCE = 0.82

  async function run(detector, timestamp, crop) {
    return PhoneFrames.toOriginal(await detector.detectForVideo(crop.image, timestamp), crop)
  }

  function candidates(result, threshold) {
    return result.detections.filter((item) => PhoneFrames.confidence(item) >= threshold)
      .sort((a, b) => PhoneFrames.confidence(b) - PhoneFrames.confidence(a))
  }

  async function confirmed(detector, frame, candidate, nextTimestamp) {
    if (await PhoneFrames.confirm(detector, frame, candidate, nextTimestamp())) return true
    return PhoneFrames.confirmDark(detector, frame, candidate, nextTimestamp())
  }

  function overlapsAny(box, list) {
    const area = box.width * box.height
    return list.some((other) => {
      const target = other.boundingBox
      const left = Math.max(box.originX, target.originX)
      const top = Math.max(box.originY, target.originY)
      const right = Math.min(box.originX + box.width, target.originX + target.width)
      const bottom = Math.min(box.originY + box.height, target.originY + target.height)
      const intersection = Math.max(0, right - left) * Math.max(0, bottom - top)
      return intersection / Math.max(1, area + target.width * target.height - intersection) >= 0.35
    })
  }

  function withOtherStrong(primary, pool) {
    const kept = [{ ...primary, confirmed: true }]
    for (const item of candidates({ detections: pool }, MIN_CONFIDENCE)) {
      if (!overlapsAny(item.boundingBox, kept)) kept.push(item)
    }
    return { detections: kept }
  }

  async function full(detector, frame, timestamp) {
    let result = await run(detector, timestamp, PhoneFrames.full(frame))
    const strong = candidates(result, STRONG_CONFIDENCE)[0]
    if (strong) return result

    const collected = [...result.detections]
    let cropIndex = 0
    const nextTimestamp = () => timestamp + (++cropIndex) * 0.01
    const checked = new Set()
    for (const candidate of candidates(result, MIN_CONFIDENCE)) {
      checked.add(candidate)
      if (await confirmed(detector, frame, candidate, nextTimestamp)) {
        return withOtherStrong(candidate, collected)
      }
    }

    for (let row = 0; row < 2; row++) {
      result = await run(detector, nextTimestamp(), PhoneFrames.tileRow(frame, row))
      collected.push(...result.detections)
      const tileStrong = candidates(result, STRONG_CONFIDENCE)[0]
      if (tileStrong) return withOtherStrong(tileStrong, collected)
    }

    const remaining = candidates({ detections: collected }, CANDIDATE_CONFIDENCE)
      .filter((item) => !checked.has(item)).slice(0, 2)
    for (const candidate of remaining) {
      if (await confirmed(detector, frame, candidate, nextTimestamp)) {
        return withOtherStrong(candidate, collected)
      }
    }
    return { detections: [] }
  }

  return { full, minConfidence: MIN_CONFIDENCE }
})()
