const PhoneScan = (() => {
  const MIN_CONFIDENCE = 0.74
  const EDGE_CANDIDATE_CONFIDENCE = 0.55
  const STRONG_CONFIDENCE = 0.78
  const MAX_DEVICES = 5
  let scanIndex = 0

  async function run(detector, timestamp, crop) {
    return PhoneFrames.toOriginal(await detector.detectForVideo(crop.image, timestamp), crop)
  }

  function candidates(result, threshold) {
    return result.detections.filter((item) => PhoneFrames.confidence(item) >= threshold)
      .sort((a, b) => PhoneFrames.confidence(b) - PhoneFrames.confidence(a))
  }

  async function confirmedScore(detector, frame, candidate, nextTimestamp) {
    const zoomScore = await PhoneFrames.confirm(detector, frame, candidate, nextTimestamp(), MIN_CONFIDENCE)
    if (zoomScore) return Math.max(PhoneFrames.confidence(candidate), zoomScore)
    const darkScore = await PhoneFrames.confirmDark(detector, frame, candidate, nextTimestamp(), MIN_CONFIDENCE)
    return darkScore ? Math.max(PhoneFrames.confidence(candidate), darkScore) : 0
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

  function withOtherStrong(primary, pool, scoreOverride = 0) {
    const score = Math.max(PhoneFrames.confidence(primary), scoreOverride)
    const updated = score > PhoneFrames.confidence(primary)
      ? { ...primary, confirmed: true, categories: [{ ...primary.categories[0], score }, ...primary.categories.slice(1)] }
      : { ...primary, confirmed: true }
    const kept = [updated]
    for (const item of candidates({ detections: pool }, MIN_CONFIDENCE)) {
      if (!overlapsAny(item.boundingBox, kept)) {
        kept.push(item)
        if (kept.length >= MAX_DEVICES) break
      }
    }
    return { detections: kept }
  }

  async function full(detector, frame, timestamp) {
    const mosaicInterval = detector?.delegate === 'WebGPU' ? 2 : 6
    const runMosaic = scanIndex++ % mosaicInterval === 0
    let result = await run(detector, timestamp, PhoneFrames.full(frame))
    const strong = candidates(result, STRONG_CONFIDENCE)[0]
    if (strong) return result

    const collected = [...result.detections]
    let cropIndex = 0
    const nextTimestamp = () => timestamp + (++cropIndex) * 0.01
    const checked = new Set()
    for (const candidate of candidates(result, MIN_CONFIDENCE)) {
      checked.add(candidate)
      const score = await confirmedScore(detector, frame, candidate, nextTimestamp)
      if (score >= MIN_CONFIDENCE) return withOtherStrong(candidate, collected, score)
    }
    if (!runMosaic) return { detections: [] }

    for (let row = 0; row < 2; row++) {
      result = await run(detector, nextTimestamp(), PhoneFrames.tileRow(frame, row))
      collected.push(...result.detections)
      const tileStrong = candidates(result, 0.93)[0]
      if (tileStrong) return withOtherStrong(tileStrong, collected)
    }

    const remaining = candidates({ detections: collected }, EDGE_CANDIDATE_CONFIDENCE)
      .filter((item) => !checked.has(item)).slice(0, 2)
    for (const candidate of remaining) {
      const score = await confirmedScore(detector, frame, candidate, nextTimestamp)
      if (score >= MIN_CONFIDENCE) return withOtherStrong(candidate, collected, score)
    }
    return { detections: [] }
  }

  return { full, minConfidence: MIN_CONFIDENCE }
})()
