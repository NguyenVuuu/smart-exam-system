/* One local detector fine-tuned for phones and tablets. */
const PhoneYolo = (() => {
  const SIZE = 640
  const MIN_SCORE = 0.25
  const MODEL = {
    file: 'yolo11n-devices.onnx?v=652bebf966f4',
    name: 'yolo11n-devices', version: '652bebf966f4', classIndex: 67,
  }
  let canvas = null

  function tensorFor(image, pixels) {
    canvas ??= new OffscreenCanvas(SIZE, SIZE)
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new Error('YOLO canvas unavailable')
    context.drawImage(image, 0, 0, SIZE, SIZE)
    const rgba = context.getImageData(0, 0, SIZE, SIZE).data
    const plane = SIZE * SIZE
    const inv255 = 1 / 255
    for (let pixel = 0; pixel < plane; pixel++) {
      const offset = pixel * 4
      pixels[pixel] = rgba[offset] * inv255
      pixels[plane + pixel] = rgba[offset + 1] * inv255
      pixels[2 * plane + pixel] = rgba[offset + 2] * inv255
    }
    return new ort.Tensor('float32', pixels, [1, 3, SIZE, SIZE])
  }

  function boxIou(first, second) {
    const left = Math.max(first.originX, second.originX)
    const top = Math.max(first.originY, second.originY)
    const right = Math.min(first.originX + first.width, second.originX + second.width)
    const bottom = Math.min(first.originY + first.height, second.originY + second.height)
    const intersection = Math.max(0, right - left) * Math.max(0, bottom - top)
    if (!intersection) return 0
    return intersection / (first.width * first.height + second.width * second.height - intersection)
  }

  function detectionsFrom(output) {
    const values = output.data
    const dimensions = output.dims
    const count = dimensions[2]
    if (dimensions.length !== 3 || dimensions[1] !== 84 || !count) {
      throw new Error('Unexpected YOLO output shape')
    }
    const candidates = []
    for (let index = 0; index < count; index++) {
      const score = values[(4 + MODEL.classIndex) * count + index]
      if (score < MIN_SCORE) continue
      const centerX = values[index], centerY = values[count + index]
      const width = values[2 * count + index], height = values[3 * count + index]
      if (![centerX, centerY, width, height].every(Number.isFinite) || width <= 0 || height <= 0) continue
      const left = Math.max(0, centerX - width / 2)
      const top = Math.max(0, centerY - height / 2)
      const right = Math.min(SIZE, centerX + width / 2)
      const bottom = Math.min(SIZE, centerY + height / 2)
      if (right <= left || bottom <= top) continue
      candidates.push({
        model: MODEL.name, modelVersion: MODEL.version,
        categories: [{ categoryName: 'handheld device', score }],
        boundingBox: { originX: left, originY: top, width: right - left, height: bottom - top },
      })
    }
    candidates.sort((a, b) => b.categories[0].score - a.categories[0].score)
    const kept = []
    for (const candidate of candidates) {
      if (kept.some((existing) => boxIou(existing.boundingBox, candidate.boundingBox) >= 0.45)) continue
      kept.push(candidate)
      if (kept.length >= 5) break
    }
    return { detections: kept }
  }

  async function create() {
    ort.env.wasm.wasmPaths = new URL('../yolo/', self.location.href).href
    ort.env.wasm.numThreads = 1
    const modelUrl = new URL(`../models/${MODEL.file}`, self.location.href).href
    let session = null
    let delegate = 'WASM'
    if (typeof navigator !== 'undefined' && navigator.gpu) {
      try {
        session = await ort.InferenceSession.create(modelUrl, { executionProviders: ['webgpu'] })
        const warmup = new ort.Tensor('float32', new Float32Array(3 * SIZE * SIZE), [1, 3, SIZE, SIZE])
        let out
        try { out = await session.run({ [session.inputNames[0]]: warmup }) }
        finally {
          if (out) for (const tensor of Object.values(out)) tensor.dispose()
          warmup.dispose()
        }
        delegate = 'WebGPU'
      } catch {
        if (session) { try { await session.release() } catch { /* ignore */ } }
        session = null
      }
    }
    if (!session) {
      session = await ort.InferenceSession.create(modelUrl, { executionProviders: ['wasm'] })
    }
    const buffers = []
    async function detect(image) {
      const pixels = buffers.pop() ?? new Float32Array(3 * SIZE * SIZE)
      let input
      let results
      try {
        input = tensorFor(image, pixels)
        results = await session.run({ [session.inputNames[0]]: input })
        return detectionsFrom(results[session.outputNames[0]])
      } finally {
        try { if (results) for (const output of Object.values(results)) output.dispose() }
        finally {
          input?.dispose()
          if (!buffers.length) buffers.push(pixels)
        }
      }
    }
    return {
      delegate,
      detectForVideo: detect,
      close() { void session.release() },
    }
  }

  return { create, detectionsFrom }
})()
