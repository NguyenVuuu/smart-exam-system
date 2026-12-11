const FaceIssue = (() => {
  function box(landmarks) {
    if (!landmarks || landmarks.length < 50) return null
    const points = landmarks.filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y))
    if (points.length < 50) return null
    const left = Math.min(...points.map((point) => point.x))
    const right = Math.max(...points.map((point) => point.x))
    const top = Math.min(...points.map((point) => point.y))
    const bottom = Math.max(...points.map((point) => point.y))
    const width = right - left, height = bottom - top
    if (width < 0.08 || height < 0.08 || width * height < 0.008) return null
    return { left, right, top, bottom, width, height, area: width * height }
  }

  function distinct(first, second) {
    const overlap = Math.max(0, Math.min(first.right, second.right) - Math.max(first.left, second.left))
      * Math.max(0, Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top))
    const union = first.area + second.area - overlap
    return overlap / Math.max(0.0001, union) < 0.25
  }

  function isRealSecondFace(primary, candidate) {
    // Reject tiny background posters/boxes or ghost detections near hands
    if (candidate.width < 0.11 || candidate.height < 0.12 || candidate.area < 0.015) return false
    if (candidate.area < primary.area * 0.22) return false
    return distinct(primary, candidate)
  }

  function blendshapeScore(categories, name) {
    if (!categories) return 0
    for (let i = 0; i < categories.length; i++) {
      if (categories[i].categoryName === name) return categories[i].score ?? 0
    }
    return 0
  }

  function irisHorizontalOffset(landmarks) {
    if (!landmarks || landmarks.length < 474) return null
    const lOuter = landmarks[33], lInner = landmarks[133], lIris = landmarks[468]
    const rInner = landmarks[362], rOuter = landmarks[263], rIris = landmarks[473]
    if (!lOuter || !lInner || !lIris || !rInner || !rOuter || !rIris) return null
    const lWidth = lInner.x - lOuter.x
    const rWidth = rOuter.x - rInner.x
    if (Math.abs(lWidth) < 0.014 || Math.abs(rWidth) < 0.014) return null
    const lRatio = (lIris.x - lOuter.x) / lWidth
    const rRatio = (rIris.x - rInner.x) / rWidth
    if (!Number.isFinite(lRatio) || !Number.isFinite(rRatio)) return null
    return Math.abs(((lRatio + rRatio) / 2) - 0.5)
  }

  function isEyeGazeAway(result, landmarks) {
    const categories = result.faceBlendshapes?.[0]?.categories
    if (!categories || !categories.length) return false
    const blink = (blendshapeScore(categories, 'eyeBlinkLeft') + blendshapeScore(categories, 'eyeBlinkRight')) / 2

    const lookLeft = (blendshapeScore(categories, 'eyeLookOutLeft') + blendshapeScore(categories, 'eyeLookInRight')) / 2
    const lookRight = (blendshapeScore(categories, 'eyeLookInLeft') + blendshapeScore(categories, 'eyeLookOutRight')) / 2
    const lookDown = (blendshapeScore(categories, 'eyeLookDownLeft') + blendshapeScore(categories, 'eyeLookDownRight')) / 2
    const lookUp = (blendshapeScore(categories, 'eyeLookUpLeft') + blendshapeScore(categories, 'eyeLookUpRight')) / 2

    // Looking down naturally lowers eyelids slightly, so allow slightly higher blink score for lookDown
    if (lookDown >= 0.55 && blink < 0.68) return true
    if (blink >= 0.45) return false

    const horizMax = Math.max(lookLeft, lookRight)
    const irisOffset = irisHorizontalOffset(landmarks)

    if (horizMax >= 0.70) return true
    if (horizMax >= 0.54 && (irisOffset === null || irisOffset >= 0.15)) return true
    if (lookUp >= 0.60) return true
    return false
  }

  function detect(result) {
    if (!result.faceLandmarks.length) return 'NO_FACE'
    const boxes = result.faceLandmarks.map(box).filter(Boolean).sort((a, b) => b.area - a.area)
    if (!boxes.length) return 'NO_FACE'
    if (boxes.length > 1 && boxes.some((item, index) => index > 0 && isRealSecondFace(boxes[0], item))) {
      return 'MULTIPLE_FACES'
    }
    const landmarks = result.faceLandmarks[0]
    const nose = landmarks[1], left = landmarks[33], right = landmarks[263]
    const forehead = landmarks[10], chin = landmarks[152]
    if (!nose || !left || !right) return null

    const offset = Math.abs(nose.x - (left.x + right.x) / 2) / Math.max(0.001, Math.abs(right.x - left.x))
    const matrix = result.facialTransformationMatrixes?.[0]?.data
    const yaw = matrix?.length >= 16 ? Math.atan2(matrix[8], Math.hypot(matrix[0], matrix[4])) * 180 / Math.PI : null
    const pitch = matrix?.length >= 16 ? Math.atan2(-matrix[9], matrix[10]) * 180 / Math.PI : null

    // Direct 2D vertical head-tilt check (robust for looking down at desk/lap or looking up)
    let noseVerticalRatio = null
    if (forehead && chin && chin.y - forehead.y > 0.05) {
      noseVerticalRatio = (nose.y - forehead.y) / (chin.y - forehead.y)
    }

    const headTurnedYaw = offset > 0.50 && (yaw === null || Math.abs(yaw) > 30)
    const headTiltedPitch = (pitch !== null && Math.abs(pitch) > 20)
      || (noseVerticalRatio !== null && (noseVerticalRatio >= 0.69 || noseVerticalRatio <= 0.44))

    if (headTurnedYaw || headTiltedPitch) return 'LOOKING_AWAY'
    if (isEyeGazeAway(result, landmarks)) return 'LOOKING_AWAY'
    return null
  }

  return { detect }
})()
